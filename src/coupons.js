import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createPdf, escapePdfText, estimateTextWidth, wrapText } from './render.js';

// A4 portrait sheets of cut-out gift coupons ("date cards").
const PAGE = { width: 595.28, height: 841.89 };
const MARGIN = 28;
const NOTE_SPACE = 22;
const HEADER_SPACE = 64;
export const COUPON_LAYOUTS = {
  '2x4': { cols: 2, rows: 4, scale: 1 },
  '3x4': { cols: 3, rows: 4, scale: 0.78 },
  '1x4': { cols: 1, rows: 4, scale: 1.05, ticket: true }
};

// ink: titles, frame: outer border, accent: inner border and tags, mark: dots and labels, paper: card fill.
export const COUPON_THEMES = {
  classic: { ink: '0.13 0.16 0.29', frame: '0.13 0.16 0.29', accent: '0.89 0.69 0.24', mark: '0.86 0.24 0.24', muted: '0.47 0.51 0.61', rule: '0.66 0.72 0.84', paper: null, ticket: false },
  cinema: { ink: '0.27 0.12 0.10', frame: '0.62 0.11 0.13', accent: '0.78 0.58 0.22', mark: '0.62 0.11 0.13', muted: '0.45 0.33 0.28', rule: '0.78 0.66 0.52', paper: '0.99 0.95 0.86', ticket: true, serial: true },
  ballet: { ink: '0.29 0.19 0.36', frame: '0.29 0.19 0.36', accent: '0.80 0.56 0.55', mark: '0.80 0.47 0.52', muted: '0.52 0.42 0.52', rule: '0.86 0.72 0.74', paper: '0.99 0.94 0.94', ticket: true }
};
const CUT_LINE = '0.66 0.72 0.84';

export const n = (value) => Number(value.toFixed(2));

// The built-in PDF fonts only cover plain Latin text, so smart punctuation from an AI is flattened.
export function plainText(value) {
  return String(value ?? '')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/…/g, '...')
    .replace(/[^\x20-\x7E\n]/g, '')
    .trim();
}

export function roundedRect(x, y, w, h, r, op = 'S') {
  const k = r * 0.5523;
  return [
    `${n(x + r)} ${n(y)} m`, `${n(x + w - r)} ${n(y)} l`,
    `${n(x + w - r + k)} ${n(y)} ${n(x + w)} ${n(y + r - k)} ${n(x + w)} ${n(y + r)} c`,
    `${n(x + w)} ${n(y + h - r)} l`,
    `${n(x + w)} ${n(y + h - r + k)} ${n(x + w - r + k)} ${n(y + h)} ${n(x + w - r)} ${n(y + h)} c`,
    `${n(x + r)} ${n(y + h)} l`,
    `${n(x + r - k)} ${n(y + h)} ${n(x)} ${n(y + h - r + k)} ${n(x)} ${n(y + h - r)} c`,
    `${n(x)} ${n(y + r)} l`,
    `${n(x)} ${n(y + r - k)} ${n(x + r - k)} ${n(y)} ${n(x + r)} ${n(y)} c`,
    op
  ].join(' ');
}

// One quarter of a circle centred on (cx, cy), from angle a1 to a2 in degrees.
function quarter(cx, cy, r, a1, a2) {
  const rad = (deg) => (deg * Math.PI) / 180;
  const dir = Math.sign(a2 - a1);
  const k = 0.5523 * r;
  const [x0, y0] = [cx + (r * Math.cos(rad(a1))), cy + (r * Math.sin(rad(a1)))];
  const [x3, y3] = [cx + (r * Math.cos(rad(a2))), cy + (r * Math.sin(rad(a2)))];
  const x1 = x0 - (dir * k * Math.sin(rad(a1)));
  const y1 = y0 + (dir * k * Math.cos(rad(a1)));
  const x2 = x3 + (dir * k * Math.sin(rad(a2)));
  const y2 = y3 - (dir * k * Math.cos(rad(a2)));
  return `${n(x1)} ${n(y1)} ${n(x2)} ${n(y2)} ${n(x3)} ${n(y3)} c`;
}

// Old-style ticket: scooped corners, plus half-circle notches where the stub tears off.
export function ticketShape(x, y, w, h, r, notchX, op) {
  const rn = 7;
  const cmds = [`${n(x + r)} ${n(y)} m`];
  if (notchX) cmds.push(`${n(notchX - rn)} ${n(y)} l`, quarter(notchX, y, rn, 180, 90), quarter(notchX, y, rn, 90, 0));
  cmds.push(`${n(x + w - r)} ${n(y)} l`, quarter(x + w, y, r, 180, 90));
  cmds.push(`${n(x + w)} ${n(y + h - r)} l`, quarter(x + w, y + h, r, 270, 180));
  if (notchX) cmds.push(`${n(notchX + rn)} ${n(y + h)} l`, quarter(notchX, y + h, rn, 0, -90), quarter(notchX, y + h, rn, -90, -180));
  cmds.push(`${n(x + r)} ${n(y + h)} l`, quarter(x, y + h, r, 0, -90));
  cmds.push(`${n(x)} ${n(y + r)} l`, quarter(x, y, r, 90, 0), `h ${op}`);
  return cmds.join(' ');
}

export const dot = (cx, cy, r) => roundedRect(cx - r, cy - r, r * 2, r * 2, r, 'f');

function textWidth(text, size, font, tracking = 0) {
  // The shared estimate is tuned for regular weights; bold caps run wider.
  const base = estimateTextWidth(text, size, font) * (font === 'F4' ? 1.2 : 1);
  return base + (tracking * Math.max(0, text.length - 1));
}

export function centered(text, cx, y, size, font, color, tracking = 0) {
  const width = textWidth(text, size, font, tracking);
  const x = cx - (width / 2);
  return { cmd: `${color} rg BT /${font} ${n(size)} Tf ${tracking} Tc ${n(x)} ${n(y)} Td (${escapePdfText(text)}) Tj ET`, x, width };
}

// How many characters fit across a width at a font size (rough average glyph width).
const charsFor = (width, size) => Math.max(8, Math.floor(width / (size * 0.52)));

function fieldRow(label, value, x, y, right, s, t) {
  const lineX = x + (44 * s);
  const cmds = [
    `${t.mark} rg BT /F4 ${n(6.8 * s)} Tf ${n(1.6 * s)} Tc ${n(x)} ${n(y)} Td (${label}) Tj ET`,
    `${t.rule} RG 0.6 w ${n(lineX)} ${n(y - 1.5)} m ${n(right)} ${n(y - 1.5)} l S`
  ];
  if (value) cmds.push(`${t.ink} rg BT /F3 ${n(10 * s)} Tf 0 Tc ${n(lineX + 3)} ${n(y + 0.5)} Td (${escapePdfText(value)}) Tj ET`);
  return cmds;
}

// Tag, title and description, centred on cx and starting at top.
function headline(coupon, cx, top, width, s, t, bottomY) {
  const cmds = [];
  const tagSize = 7.2 * s;
  const tag = centered(plainText(coupon.for || 'A gift for you').toUpperCase(), cx, top - (30 * s), tagSize, 'F4', t.accent, 2.2 * s);
  cmds.push(tag.cmd, `${t.mark} rg`, dot(tag.x - (8 * s), top - (27.5 * s), 1.7 * s), dot(tag.x + tag.width + (8 * s), top - (27.5 * s), 1.7 * s));

  let cursor = top - (52 * s);
  const titleSize = 17 * s;
  for (const line of wrapText(plainText(coupon.title), charsFor(width, titleSize)).slice(0, 2)) {
    cmds.push(centered(line, cx, cursor, titleSize, 'F2', t.ink).cmd);
    cursor -= 19 * s;
  }
  cursor -= s;

  // Auto-scale description text to fit all content
  const availableHeight = cursor - bottomY;
  const minBodySize = 8 * s;
  const maxBodySize = 13 * s;
  const lineSpacing = 16;
  let bodySize = maxBodySize;
  let descriptionLines = [];

  // Try font sizes from largest to smallest until text fits
  while (bodySize >= minBodySize) {
    const charsPerLine = charsFor(width, bodySize);
    const wrapped = wrapText(plainText(coupon.description), charsPerLine);
    const neededHeight = wrapped.length * (lineSpacing * s);

    if (neededHeight <= availableHeight) {
      descriptionLines = wrapped;
      break;
    }
    bodySize -= 0.5 * s;
  }

  // If still doesn't fit at minimum size, use minimum size and show as many lines as fit
  if (descriptionLines.length === 0) {
    bodySize = minBodySize;
    const charsPerLine = charsFor(width, bodySize);
    const wrapped = wrapText(plainText(coupon.description), charsPerLine);
    const maxLines = Math.floor(availableHeight / (lineSpacing * s));
    descriptionLines = wrapped.slice(0, maxLines);
  }

  for (const line of descriptionLines) {
    cmds.push(centered(line, cx, cursor, bodySize, 'F3', t.muted).cmd);
    cursor -= lineSpacing * s;
  }
  return cmds;
}

function couponContent(coupon, cell, layout, sheet, t, serial) {
  const s = layout.scale;
  const { x, y, w, h } = cell;
  const card = { x: x + 7, y: y + 7, w: w - 14, h: h - 14 };
  const pad = 18 * s;
  const stubX = layout.ticket ? card.x + (card.w * 0.68) : null;
  const cmds = [];
  if (t.ticket) {
    if (t.paper) cmds.push(`${t.paper} rg`, ticketShape(card.x, card.y, card.w, card.h, 11, stubX, 'f'));
    cmds.push(`${t.frame} RG 1.3 w`, ticketShape(card.x, card.y, card.w, card.h, 11, stubX, 'S'));
    cmds.push(`${t.accent} RG 0.8 w`, ticketShape(card.x + 5, card.y + 5, card.w - 10, card.h - 10, 9, stubX, 'S'));
  } else {
    if (t.paper) cmds.push(`${t.paper} rg`, roundedRect(card.x, card.y, card.w, card.h, 9, 'f'));
    cmds.push(`${t.frame} RG 1.1 w`, roundedRect(card.x, card.y, card.w, card.h, 9));
    cmds.push(`${t.accent} RG 1.4 w`, roundedRect(card.x + 5, card.y + 5, card.w - 10, card.h - 10, 6));
  }

  if (!layout.ticket) {
    const bottomY = y + 24 + (28 * s) + (20 * s);
    cmds.push(...headline(coupon, x + (w / 2), y + h, card.w - (pad * 2), s, t, bottomY));
    cmds.push(...fieldRow('WHEN', plainText(coupon.when), card.x + pad, y + 24 + (28 * s), card.x + card.w - pad, s, t));
    cmds.push(...fieldRow('WHERE', plainText(coupon.where), card.x + pad, y + 24 + (9 * s), card.x + card.w - pad, s, t));
    if (sheet.footer) cmds.push(centered(sheet.footer, x + (w / 2), y + 17.5, 6.2 * s, 'F1', t.muted, 0.6).cmd);
    return cmds;
  }

  // Ticket: headline on the left, a perforated stub on the right holding when/where.
  const mainW = stubX - card.x;
  const stubCx = stubX + ((card.x + card.w - stubX) / 2);
  cmds.push(`${t.accent} RG 1 w [2 3] 0 d ${n(stubX)} ${n(card.y + 8)} m ${n(stubX)} ${n(card.y + card.h - 8)} l S [] 0 d`);
  const bottomY = y + (h / 2) - (28 * s) - (20 * s);
  cmds.push(...headline(coupon, card.x + (mainW / 2), y + h - (24 * s), mainW - (pad * 2), s, t, bottomY));
  cmds.push(centered(sheet.stub, stubCx, y + h - (36 * s), 7.2 * s, 'F4', t.accent, 2.2 * s).cmd);
  if (t.serial) cmds.push(centered(`No. ${String(serial).padStart(5, '0')}`, stubCx, y + h - (50 * s), 8 * s, 'F5', t.muted).cmd);
  cmds.push(...fieldRow('WHEN', plainText(coupon.when), stubX + pad, y + (h / 2) - (4 * s), card.x + card.w - pad, s, t));
  cmds.push(...fieldRow('WHERE', plainText(coupon.where), stubX + pad, y + (h / 2) - (28 * s), card.x + card.w - pad, s, t));
  if (sheet.footer) cmds.push(centered(sheet.footer, stubCx, y + (19 * s), 6.2 * s, 'F1', t.muted, 0.6).cmd);
  return cmds;
}

function sheetContent(coupons, sheet, layout, firstSerial) {
  const t = COUPON_THEMES[sheet.theme];
  const headerSpace = sheet.title || sheet.subtitle ? HEADER_SPACE : 0;
  const gridTop = PAGE.height - MARGIN - headerSpace;
  const cellW = (PAGE.width - (MARGIN * 2)) / layout.cols;
  const cellH = (gridTop - MARGIN - NOTE_SPACE) / layout.rows;
  const cmds = ['q', `1 1 1 rg 0 0 ${PAGE.width} ${PAGE.height} re f`];

  if (headerSpace) {
    const cx = PAGE.width / 2;
    const top = PAGE.height - MARGIN;
    if (sheet.title) cmds.push(centered(sheet.title, cx, top - 24, 24, 'F2', t.ink).cmd);
    if (sheet.subtitle) cmds.push(centered(sheet.subtitle, cx, top - 44, 11, 'F3', t.muted).cmd);
    cmds.push(`${t.accent} RG 1.2 w ${n(cx - 30)} ${n(top - 55)} m ${n(cx + 30)} ${n(top - 55)} l S`, `${t.mark} rg`, dot(cx, top - 55, 1.8));
  }

  coupons.forEach((coupon, index) => {
    const cell = {
      x: MARGIN + ((index % layout.cols) * cellW),
      y: gridTop - ((Math.floor(index / layout.cols) + 1) * cellH),
      w: cellW,
      h: cellH
    };
    cmds.push(`${CUT_LINE} RG 0.5 w [3 2.5] 0 d ${n(cell.x)} ${n(cell.y)} ${n(cell.w)} ${n(cell.h)} re S [] 0 d`);
    cmds.push(...couponContent(coupon, cell, layout, sheet, t, firstSerial + index));
  });
  if (sheet.note) cmds.push(centered(sheet.note, PAGE.width / 2, MARGIN + 4, 8, 'F1', t.muted).cmd);
  cmds.push('Q');
  return cmds.join('\n');
}

export function normalizeCouponSheet(input) {
  const sheet = Array.isArray(input) ? { coupons: input } : (input || {});
  const coupons = sheet.coupons || [];
  if (!Array.isArray(coupons) || coupons.length === 0) throw new Error('Coupon sheet needs a non-empty "coupons" array.');
  coupons.forEach((coupon, index) => {
    if (!coupon || !plainText(coupon.title)) throw new Error(`Coupon ${index + 1} needs a "title".`);
  });
  const layout = String(sheet.layout || '2x4');
  if (!COUPON_LAYOUTS[layout]) throw new Error(`Unknown coupon layout "${layout}". Use one of: ${Object.keys(COUPON_LAYOUTS).join(', ')}.`);
  const theme = String(sheet.theme || 'classic');
  if (!COUPON_THEMES[theme]) throw new Error(`Unknown coupon theme "${theme}". Use one of: ${Object.keys(COUPON_THEMES).join(', ')}.`);
  return {
    layout,
    theme,
    stub: plainText(sheet.stub || 'Admit one').toUpperCase(),
    title: plainText(sheet.title),
    subtitle: plainText(sheet.subtitle),
    footer: plainText(sheet.footer),
    note: sheet.note === undefined ? 'Cut along the dashed lines.' : plainText(sheet.note),
    coupons
  };
}

export function createCouponPdf(input, overrides = {}) {
  const sheet = normalizeCouponSheet({ ...(Array.isArray(input) ? { coupons: input } : input), ...overrides });
  const layout = COUPON_LAYOUTS[sheet.layout];
  const perPage = layout.cols * layout.rows;
  const pages = [];
  for (let start = 0; start < sheet.coupons.length; start += perPage) {
    pages.push(sheetContent(sheet.coupons.slice(start, start + perPage), sheet, layout, start + 1));
  }
  return createPdf(pages, PAGE);
}

export async function renderCouponSheet(sheetPath, outputDir, overrides = {}) {
  const input = JSON.parse(await readFile(sheetPath, 'utf8'));
  await mkdir(outputDir, { recursive: true });
  const pdfPath = path.join(outputDir, 'coupons.pdf');
  await writeFile(pdfPath, createCouponPdf(input, overrides), 'binary');
  return pdfPath;
}
