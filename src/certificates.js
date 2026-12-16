import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createPdf, wrapText } from './render.js';
import { COUPON_THEMES, centered, dot, n, plainText, ticketShape } from './coupons.js';

// One A4 certificate per page, landscape or portrait.
export const CERTIFICATE_ORIENTATIONS = {
  landscape: { width: 841.89, height: 595.28, top: 10, wrap: 66, nameSize: 46, sigY: 140, sigOffset: 230, badgeY: 150, badgeR: 58 },
  portrait: { width: 595.28, height: 841.89, top: 40, wrap: 46, nameSize: 50, sigY: 110, sigOffset: 140, badgeY: 318, badgeR: 84 }
};

const GREEN = '0.45 0.72 0.36';
export const CERTIFICATE_THEMES = {
  classic: { ...COUPON_THEMES.classic, badge: 'rosette' },
  gold: { ink: '0.24 0.17 0.10', frame: '0.62 0.47 0.18', accent: '0.80 0.62 0.25', mark: '0.55 0.16 0.14', muted: '0.43 0.36 0.28', paper: '0.99 0.96 0.89', badge: 'rosette' },
  ballet: { ...COUPON_THEMES.ballet, badge: 'heart' },
  kids: { ink: '0.16 0.23 0.45', frame: '0.20 0.60 0.72', accent: '0.98 0.62 0.20', mark: '0.91 0.33 0.42', muted: '0.38 0.43 0.55', paper: '1 0.98 0.90', badge: 'star', playful: true }
};
export const CERTIFICATE_BADGES = ['star', 'rosette', 'heart'];

function starPath(cx, cy, outer, inner, points, op) {
  const cmds = [];
  for (let i = 0; i < points * 2; i += 1) {
    const angle = ((90 + ((i * 180) / points)) * Math.PI) / 180;
    const r = i % 2 ? inner : outer;
    cmds.push(`${n(cx + (r * Math.cos(angle)))} ${n(cy + (r * Math.sin(angle)))} ${i ? 'l' : 'm'}`);
  }
  return `${cmds.join(' ')} h ${op}`;
}

function heartPath(cx, cy, r, op) {
  const bottom = cy - (r * 0.95);
  return [
    `${n(cx)} ${n(bottom)} m`,
    `${n(cx - (r * 1.35))} ${n(cy - (r * 0.15))} ${n(cx - (r * 0.95))} ${n(cy + r)} ${n(cx)} ${n(cy + (r * 0.5))} c`,
    `${n(cx + (r * 0.95))} ${n(cy + r)} ${n(cx + (r * 1.35))} ${n(cy - (r * 0.15))} ${n(cx)} ${n(bottom)} c`,
    `h ${op}`
  ].join(' ');
}

// Badge text on one or two lines, sized to fit the given width.
function badgeText(text, cx, cy, maxWidth, color) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines = text.length > 7 && words.length > 1
    ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')]
    : [text];
  const longest = Math.max(...lines.map((line) => line.length));
  const size = Math.min(15, maxWidth / (longest * 0.78));
  const leading = size * 1.15;
  const firstY = cy - (size * 0.35) + (((lines.length - 1) * leading) / 2);
  return lines.map((line, index) => centered(line, cx, firstY - (index * leading), size, 'F4', color, 0.8).cmd);
}

function ribbons(cx, cy, r, color) {
  const bottom = cy - r - 34;
  return [
    `${color} rg`,
    `${n(cx - 34)} ${n(cy - 10)} m ${n(cx - 8)} ${n(cy - 10)} l ${n(cx - 16)} ${n(bottom)} l ${n(cx - 25)} ${n(bottom + 10)} l ${n(cx - 38)} ${n(bottom + 4)} l h f`,
    `${n(cx + 34)} ${n(cy - 10)} m ${n(cx + 8)} ${n(cy - 10)} l ${n(cx + 16)} ${n(bottom)} l ${n(cx + 25)} ${n(bottom + 10)} l ${n(cx + 38)} ${n(bottom + 4)} l h f`
  ];
}

function badge(kind, cx, cy, r, text, t) {
  const paper = t.paper || '1 1 1';
  const cmds = [];
  if (kind === 'star') {
    cmds.push(`${t.mark} rg`, starPath(cx + 3, cy - 3, r * 1.12, r * 0.6, 5, 'f'));
    cmds.push(`${t.accent} rg`, starPath(cx, cy, r * 1.12, r * 0.6, 5, 'f'));
    cmds.push(`${paper} RG 1.4 w [3 2.5] 0 d`, starPath(cx, cy, r * 0.97, r * 0.52, 5, 'S'), '[] 0 d');
    cmds.push(...badgeText(text, cx, cy - (r * 0.04), r * 0.88, paper));
  } else if (kind === 'heart') {
    cmds.push(`${t.mark} rg`, heartPath(cx, cy, r, 'f'));
    cmds.push(`${paper} RG 1.2 w [3 2.5] 0 d`, heartPath(cx, cy, r * 0.84, 'S'), '[] 0 d');
    cmds.push(...badgeText(text, cx, cy + (r * 0.12), r * 1.05, paper));
  } else {
    cmds.push(...ribbons(cx, cy, r, t.playful ? t.frame : t.mark));
    cmds.push(`${t.mark} rg`, starPath(cx, cy, r, r * 0.88, 24, 'f'));
    cmds.push(`${t.accent} rg`, dot(cx, cy, r * 0.78));
    cmds.push(`${paper} RG 1.4 w`, starPath(cx, cy, r * 0.7, r * 0.7, 36, 'S'));
    cmds.push(`${paper} RG 0.6 w [2 2] 0 d`, starPath(cx, cy, r * 0.62, r * 0.62, 36, 'S'), '[] 0 d');
    cmds.push(...badgeText(text, cx, cy, r * 1.05, paper));
  }
  return cmds;
}

// Playful extras: bunting along the top, stars and dots in the corners, sparkles by the badge.
function playful(t, g) {
  const { width: W, height: H } = g;
  const colors = [t.mark, t.accent, t.frame, GREEN];
  const cmds = [];
  const x0 = 80;
  const x1 = W - 80;
  const yTop = H - 50;
  const sag = 16;
  const at = (s) => [x0 + ((x1 - x0) * s), yTop - (sag * 4 * s * (1 - s))];
  const stringPts = Array.from({ length: 41 }, (_, i) => at(i / 40));
  cmds.push(`${t.muted} RG 0.8 w ${stringPts.map(([x, y], i) => `${n(x)} ${n(y)} ${i ? 'l' : 'm'}`).join(' ')} S`);
  const flags = Math.round((x1 - x0) / 34);
  for (let i = 0; i < flags; i += 1) {
    const [ax, ay] = at((i + 0.12) / flags);
    const [bx, by] = at((i + 0.88) / flags);
    cmds.push(`${colors[i % 4]} rg ${n(ax)} ${n(ay)} m ${n(bx)} ${n(by)} l ${n((ax + bx) / 2)} ${n(((ay + by) / 2) - 20)} l h f`);
  }
  for (let i = 0; i < 24; i += 1) {
    const dx = 70 + ((i * 37) % 80);
    const dy = 54 + ((i * 53) % 36);
    const x = i % 2 ? W - dx : dx;
    const y = i % 4 < 2 ? dy : H - dy - 52;
    cmds.push(`${colors[i % 4]} rg`, i % 3 === 0 ? starPath(x, y, 6, 2.6, 5, 'f') : dot(x, y, 1.8 + (i % 3)));
  }
  const sparkle = g.badgeR + 26;
  for (const [sx, sy, size] of [[-sparkle, 18, 7], [sparkle, 26, 9], [-sparkle + 10, -22, 5], [sparkle - 8, -18, 5]]) {
    cmds.push(`${t.accent} rg`, starPath((g.width / 2) + sx, g.badgeY + sy, size, size * 0.4, 4, 'f'));
  }
  return cmds;
}

function signatureColumn(label, value, cx, y, t) {
  const cmds = [`${t.muted} RG 0.7 w ${n(cx - 90)} ${y} m ${n(cx + 90)} ${y} l S`];
  if (value) cmds.push(centered(value, cx, y + 6, 15, 'F3', t.ink).cmd);
  cmds.push(centered(label, cx, y - 14, 7.5, 'F4', t.muted, 2.5).cmd);
  return cmds;
}

function certificateContent(cert, t, g) {
  const { width: W, height: H } = g;
  const cx = W / 2;
  const top = H - g.top;
  const cmds = ['q', `1 1 1 rg 0 0 ${W} ${H} re f`];
  if (t.paper) cmds.push(`${t.paper} rg 22 22 ${n(W - 44)} ${n(H - 44)} re f`);
  cmds.push(`${t.frame} RG 2.5 w 22 22 ${n(W - 44)} ${n(H - 44)} re S`);
  cmds.push(`${t.accent} RG 1.2 w`, ticketShape(32, 32, W - 64, H - 64, 26, null, 'S'));
  cmds.push(`${t.accent} RG 0.5 w`, ticketShape(38, 38, W - 76, H - 76, 22, null, 'S'));
  if (t.playful) cmds.push(...playful(t, g));
  else cmds.push(`${t.mark} rg`, dot(62, 62, 2.5), dot(W - 62, 62, 2.5), dot(62, H - 62, 2.5), dot(W - 62, H - 62, 2.5));

  const title = plainText(cert.title || 'Certificate of Achievement');
  const match = title.match(/^(certificate of)\s+(.+)$/i);
  if (match) {
    cmds.push(centered(match[1].toUpperCase(), cx, top - 98, 10, 'F4', t.accent, 4).cmd);
    cmds.push(centered(match[2], cx, top - 146, 44, 'F2', t.ink).cmd);
  } else {
    cmds.push(centered(title, cx, top - 136, 40, 'F2', t.ink).cmd);
  }
  cmds.push(`${t.accent} RG 1.2 w ${n(cx - 50)} ${n(top - 168)} m ${n(cx + 50)} ${n(top - 168)} l S`, `${t.mark} rg`, dot(cx, top - 168, 2));

  cmds.push(centered(plainText(cert.presentedLine || 'This is proudly presented to').toUpperCase(), cx, top - 204, 8.5, 'F4', t.muted, 3).cmd);
  cmds.push(centered(plainText(cert.name), cx, top - 260, g.nameSize, 'F6', t.ink).cmd);
  cmds.push(`${t.accent} RG 0.8 w ${n(cx - 190)} ${n(top - 276)} m ${n(cx + 190)} ${n(top - 276)} l S`);

  let y = top - 308;
  for (const line of wrapText(plainText(cert.achievement), g.wrap).slice(0, 3)) {
    cmds.push(centered(line, cx, y, 15, 'F3', t.muted).cmd);
    y -= 21;
  }

  cmds.push(...signatureColumn('DATE', plainText(cert.date), cx - g.sigOffset, g.sigY, t));
  cmds.push(...signatureColumn(plainText(cert.signedLabel || 'Signed').toUpperCase(), plainText(cert.signedBy), cx + g.sigOffset, g.sigY, t));
  const kind = cert.badge || t.badge;
  cmds.push(...badge(kind, cx, g.badgeY, g.badgeR, plainText(cert.seal || 'Well done').toUpperCase().slice(0, 14), t));
  if (cert.footer) cmds.push(centered(plainText(cert.footer), cx, 48, 7, 'F1', t.muted, 0.6).cmd);
  cmds.push('Q');
  return cmds.join('\n');
}

const choose = (map, value, what) => {
  if (!map[value]) throw new Error(`Unknown certificate ${what} "${value}". Use one of: ${Object.keys(map).join(', ')}.`);
  return map[value];
};

export function normalizeCertificates(input) {
  const doc = Array.isArray(input) ? { certificates: input } : (input?.certificates ? input : { ...input, certificates: [input] });
  if (!Array.isArray(doc.certificates) || doc.certificates.length === 0) throw new Error('Certificates file needs a non-empty "certificates" array.');
  // Top-level values act as defaults for every certificate.
  const shared = Object.fromEntries(['footer', 'seal', 'badge', 'signedBy', 'signedLabel', 'date', 'title'].filter((key) => doc[key] !== undefined).map((key) => [key, doc[key]]));
  const certificates = doc.certificates.map((cert) => ({ ...shared, ...cert }));
  certificates.forEach((cert, index) => {
    if (!cert || !plainText(cert.name)) throw new Error(`Certificate ${index + 1} needs a "name".`);
    if (!plainText(cert.achievement)) throw new Error(`Certificate ${index + 1} needs an "achievement".`);
    if (cert.badge && !CERTIFICATE_BADGES.includes(cert.badge)) throw new Error(`Unknown certificate badge "${cert.badge}". Use one of: ${CERTIFICATE_BADGES.join(', ')}.`);
  });
  return { theme: String(doc.theme || 'classic'), orientation: String(doc.orientation || 'landscape'), certificates };
}

export function createCertificatePdf(input, overrides = {}) {
  const doc = normalizeCertificates(input);
  const theme = choose(CERTIFICATE_THEMES, overrides.theme || doc.theme, 'theme');
  const g = choose(CERTIFICATE_ORIENTATIONS, overrides.orientation || doc.orientation, 'orientation');
  return createPdf(doc.certificates.map((cert) => certificateContent(cert, theme, g)), g);
}

export async function renderCertificates(filePath, outputDir, overrides = {}) {
  const input = JSON.parse(await readFile(filePath, 'utf8'));
  await mkdir(outputDir, { recursive: true });
  const pdfPath = path.join(outputDir, 'certificates.pdf');
  await writeFile(pdfPath, createCertificatePdf(input, overrides), 'binary');
  return pdfPath;
}
