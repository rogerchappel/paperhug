import { readFileSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createPdf, escapePdfText, estimateTextWidth } from './render.js';
import { ticketShape, dot, n } from './coupons.js';

const PAGE = { width: 595.28, height: 841.89 };
const CROP = { width: 545, height: 233 };
const PRESET = 'royal-circus';
const TEXT_FIELDS = { title: 64, kicker: 48, billing: 80, topics: 60, tagline: 70, venue: 40, series: 28, admission: 20, dressCode: 27, serial: 10 };
const inputKeys = new Set([...Object.keys(TEXT_FIELDS), 'preset', 'date', 'startsAt', 'endsAt']);
let displayFont;

function textField(input, key, fallback = '') {
  if (input[key] === undefined) return fallback;
  if (typeof input[key] !== 'string') throw new Error(key + ' must be text.');
  const value = input[key].trim().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-');
  if (!/^[ -~]*$/.test(value) || value.length > TEXT_FIELDS[key]) {
    throw new Error(key + ' must fit on one line (up to ' + TEXT_FIELDS[key] + ' printable ASCII characters).');
  }
  return value;
}

function readClock(input, key) {
  if (input[key] === undefined) return null;
  const m = typeof input[key] === 'string' && /^([01][0-9]|2[0-3]):([0-5][0-9])$/.exec(input[key]);
  if (!m) throw new Error(key + ' must be in 24-hour HH:MM format.');
  return { value: (Number(m[1]) % 12 || 12) + ':' + m[2], period: Number(m[1]) < 12 ? 'AM' : 'PM' };
}
function normalizeTicket(input, preset) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Ticket input must be a JSON object.');
  for (const key of Object.keys(input)) if (!inputKeys.has(key)) throw new Error('Unknown ticket field: ' + key);
  const theme = preset ?? input.preset ?? PRESET;
  if (theme !== PRESET) throw new Error('Unknown ticket preset. Use royal-circus.');
  const t = Object.fromEntries(Object.keys(TEXT_FIELDS).map((key) =>
    [key, textField(input, key, { kicker: 'Royal Premiere', admission: 'Admit Two', serial: '00001' }[key])]));
  if (!t.title) throw new Error('Ticket needs a title.');
  const value = input.date;
  if (typeof value !== 'string' || !/^[1-9][0-9]{3}-[0-9]{2}-[0-9]{2}$/.test(value)) {
    throw new Error('Ticket date must be YYYY-MM-DD.');
  }
  const date = new Date(value + 'T00:00:00Z');
  if (Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== value) throw new Error('Ticket date must be a real date.');
  t.weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'long', timeZone: 'UTC' }).format(date).toUpperCase();
  t.dateLabel = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(date).toUpperCase();
  const start = readClock(input, 'startsAt');
  const end = readClock(input, 'endsAt');
  if (end && !start) throw new Error('endsAt requires startsAt.');
  t.timeLabel = start ? start.value + (end && start.period === end.period ? '' : ' ' + start.period)
    + (end ? ' - ' + end.value + ' ' + end.period : '') : '';
  return t;
}

function drawRoyalCircus(ticket) {
  const C={wine:'0.16 0.027 0.059', velvet:'0.285 0.043 0.094', red:'0.40 0.078 0.142', rose:'0.51 0.129 0.196', gold:'0.87 0.68 0.392', bright:'1 0.858 0.595', ivory:'1 0.947 0.806', shade:'0.60 0.40 0.223', old:'0.48 0.31 0.22', pale:'0.64 0.33 0.23'};
  const out=[];
  const vec=(s)=>out.push(s);
  const path=(d,c,w=.55)=>vec(`${c} RG ${w} w ${d} S`);
  const fill=(d,c)=>vec(`${c} rg ${d} f`);
  const line=(x,y,u,v,c=C.gold,w=.55)=>path(`${x} ${y} m ${u} ${v} l`,c,w);
  function type(s,cx,y,size,font,color,tracking=0,stretch=100) {
    if (!s) return;
    const width=(estimateTextWidth(s,size,font)+(s.length-1)*tracking)*stretch/100;
    vec(`${color} rg BT /${font} ${size} Tf ${tracking} Tc ${stretch} Tz ${n(cx-width/2)} ${y} Td (${escapePdfText(s)}) Tj ET`);
  }
  function spark(x,y,r,c=C.bright){
    fill(`${x} ${y+r} m ${x+r*.18} ${y+r*.18} l ${x+r*.74} ${y} l ${x+r*.18} ${y-r*.18} l ${x} ${y-r} l ${x-r*.18} ${y-r*.18} l ${x-r*.74} ${y} l ${x-r*.18} ${y+r*.18} l h`,c);
  }
  function jewel(x,y,r,c=C.gold){fill(`${x} ${y+r} m ${x+r} ${y} l ${x} ${y-r} l ${x-r} ${y} l h`,c);}
  function crown(x,y,s){
    vec(`q ${s} 0 0 ${s} ${x} ${y} cm`);
    fill('-13 8 m -8 4 l 0 13 l 8 4 l 13 8 l 10 -2 l -10 -2 l h',C.gold);
    path('-10 -5 m 10 -5 l',C.bright,1.05);
    jewel(0,4,2.2,C.red);
    for(const [px,py] of [[0,14],[-13,9],[13,9]]) {vec(`${C.bright} rg`);vec(dot(px,py,1.2));}
    vec('Q');
  }
  function corner(x,y,a,b){
    vec(`q ${a} 0 0 ${b} ${x} ${y} cm`);
    path('0 28 m 0 10 8 1 25 0 c 35 -1 38 8 31 10 c 26 12 22 7 25 5 c 28 2 32 5 30 7 c',C.gold,.95);
    path('0 23 m 8 19 11 12 9 7 c 7 2 2 4 2 8 c 3 12 7 11 6 8 c',C.gold,.78);
    path('2 15 m 11 15 17 11 22 3 c 21 10 16 15 10 18 c',C.shade,.65);
    path('16 2 m 18 7 17 11 14 15 c 22 13 25 8 23 3 c',C.gold,.5);
    spark(13,13,2.2);
    vec('Q');
  }
  function swag(x,y,flip){
    vec(`q ${flip} 0 0 1 ${x} ${y} cm`);
    fill('0 0 m 105 0 l 82 -15 51 -21 20 -24 c 15 -44 7 -58 0 -73 c h',C.red);
    fill('0 0 m 78 0 l 57 -12 38 -16 16 -19 c 9 -37 4 -48 0 -52 c h',C.rose);
    fill('0 0 m 53 0 l 40 -8 23 -12 12 -14 c 7 -26 5 -36 0 -42 c h',C.velvet);
    path('104 -1 m 79 -16 50 -20 20 -24 c 14 -43 8 -57 1 -71 c',C.shade,.8);
    for(let i=0;i<12;i++){const f=i*5;path(`${42+f} -2 m ${34+f*.9} -9 ${22+f*.74} -16 ${14+f*.58} ${-14-f*.17} c`,i%3===0?C.pale:C.red,.48);}
    line(7,-42,15,-44,C.gold,1);
    path('13 -43 m 15 -48 14 -50 13 -53 c',C.gold,.7);
    vec('Q');
  }
  // The same geometry feeds both outputs. Font outlines are bundled, so the display title
  // does not depend on fonts installed on the printer or on the computer creating the ticket.
  function displayTitle(value, cx) {
    displayFont ??= JSON.parse(readFileSync(new URL('./ticket-assets/premiere-display.json', import.meta.url), 'utf8'));
    const title = value.toUpperCase();
    const glyphs = [...title].map((ch) => displayFont.glyphs[ch]);
    const width = glyphs.reduce((sum, [advance]) => sum + advance, 0);
    const scale = Math.min(41 / displayFont.unitsPerEm, 300 / width);
    if (scale * displayFont.unitsPerEm < 16) throw new Error('Shorten the title to fit the ticket.');
    const left = cx - width * scale / 2;
    for (const [dx, dy, color] of [[1.55, -2.2, '0.07 0.01 0.025'], [0, 0, C.ivory]]) {
      let offset = 0;
      for (const [advance, ops] of glyphs) {
        if (ops.length) {
          vec(`q ${scale} 0 0 ${scale} ${n(left + offset * scale + dx)} ${627 + dy} cm`);
          fill(ops.map(([op,...args]) => args.join(' ') + ' ' + op).join(' '),color);
          vec('Q');
        }
        offset += advance;
      }
    }
    // Retain a selectable title without relying on viewer font substitution visually.
    vec(`q BT /F2 16 Tf 3 Tr ${n(left)} 627 Td (${escapePdfText(title)}) Tj ET Q`);
  }
  function fit(value,cx,y,size,font,color,tracking,width) {
    if (!value) return;
    const guess = estimateTextWidth(value,size,font) * 1.10 + Math.max(0,value.length-1)*tracking;
    const factor = Math.min(1,width/guess);
    type(value,cx,y,n(size*factor),font,color,n(tracking*factor));
  }
  const x=37, y=523, w=521, h=208, split=410, mid=(x+split)/2, stub=(split+x+w)/2;
  const shape=(pad,op)=>ticketShape(x+pad,y+pad,w-2*pad,h-2*pad,Math.max(7,18-pad*.52),split,op);

  vec('q 1 J 1 j');
  vec('0.66 0.56 0.49 RG .55 w [3 3] 0 d');vec(shape(-6,'S'));vec('[] 0 d');
  vec('q');vec(shape(0,'W n'));
  fill('37 523 521 208 re',C.wine);
  for(let i=0;i<25;i++){
   const d=Math.abs(i-12)/12;
   const s=(k,m)=>n(k+(1-d)*m);
   fill(`37 ${523+8.35*i} 521 8.6 re`,`${s(.15,.091)} ${s(.025,.030)} ${s(.055,.035)}`);
  }
  for(let i=0;i<=33;i++){
   const a=Math.PI*(.4+i*.066), u=mid+252*Math.cos(a), v=630+213*Math.sin(a);
   line(mid,632,n(u),n(v),i%4===0?'0.38 0.12 0.15':'0.305 0.076 0.113',i%4===0?.64:.33);
  }
  fill('410 523 148 208 re','0.96 0.85 0.65');
  for(let i=0;i<60;i++){
   const p=410+2.5*i;
   line(p,523,p,731,i%4===0?'0.90 0.77 0.54':'0.935 0.814 0.603',.24);
  }
  for(let i=0;i<19;i++){
   const p=530+i*10.5;
   line(411,p,558,p,'0.91 0.80 0.596',.22);
  }
  swag(45,721,1);swag(402,721,-1);
  vec('Q');
  for(const [i,c,a] of [[0,C.shade,1.1],[3,C.gold,1.15],[7,C.gold,.5],[10,C.shade,.38]]){
   vec(`${c} RG ${a} w`);vec(shape(i,'S'));
  }
  vec('[2.4 2.4] 0 d');line(split,533,split,721,C.old,1.05);vec('[] 0 d');
  for(const [X,Y,A,B] of [[51,538,1,1],[396,538,-1,1],[424,538,.64,.64],[544,538,-.64,.64],[424,716,.68,-.68],[544,716,-.68,-.68]]) corner(X,Y,A,B);
  for(const [px,py,r] of [[110,664,4.8],[337,664,4.8],[130,694,2.7],[317,694,2.7],[76,601,4],[371,601,4],[94,583,2.1],[353,583,2.1],[144,560,2],[303,560,2],[180,698,1.8],[267,698,1.8]]) spark(px,py,r);
  crown(mid,692,1.03);
  fit(ticket.kicker.toUpperCase(),mid,670,8.2,'F4',C.bright,2.2,270);
  displayTitle(ticket.title,mid);
  line(144,612,211,612,C.gold);line(236,612,303,612,C.gold);jewel(mid,612,4.5);jewel(217,612,1.6);jewel(230,612,1.6);
  fit(ticket.billing,mid,591,14.2,'F6',C.ivory,0,280);
  fit(ticket.topics.toUpperCase(),mid,567,7.6,'F4',C.bright,1.55,270);
  fit(ticket.tagline,mid,548,8.5,'F3',C.ivory,.18,255);
  const brown='0.35 0.093 0.13';
  fit(ticket.series.toUpperCase(),stub,700,7.1,'F4',brown,1.04,111);
  jewel(stub,684,3.4,brown);line(438,684,475,684,C.shade);line(493,684,530,684,C.shade);
  fit(ticket.admission.toUpperCase(),stub,663,16,'F2',brown,1,114);
  type(ticket.weekday,stub,634,7.4,'F4',brown,2.1);
  type(ticket.dateLabel,stub,613,15,'F2',brown,1.1);
  if (ticket.timeLabel) {
    type('CURTAINS',stub,594,6.4,'F4',brown,1.35);
    fit(ticket.timeLabel,stub,580,10,'F2',brown,.6,116);
  }
  fit(ticket.venue,stub,562,11,'F6',brown,0,114);
  if (ticket.dressCode) {
    fit('ATTIRE: ' + ticket.dressCode.toUpperCase(), stub, 547, 6.3, 'F4', brown, .55, 114);
  }
  type('No. ' + ticket.serial, stub, ticket.dressCode ? 535 : 548, 8.2, 'F5', brown, .9);
  vec('Q');
  return out.join('\n');
}

export function createTicketPdfs(input, { preset } = {}) {
  const art = drawRoyalCircus(normalizeTicket(input, preset));
  const instructions = '0.48 0.40 0.38 rg BT /F1 8 Tf 0 Tc 198 499 Td (Print on A4 at actual size. Cut around the dashed outline.) Tj ET';
  return {
    pdf: createPdf([art + '\n' + instructions], PAGE),
    preview: createPdf(['q\n1 0 0 1 -25 -511 cm\n' + art + '\nQ'], CROP)
  };
}

export async function renderTicket(inputPath, outputDir, overrides) {
  const document = JSON.parse(await readFile(inputPath, 'utf8'));
  const outputs = createTicketPdfs(document, overrides);
  await mkdir(outputDir, { recursive: true });
  const pdf = path.join(outputDir, 'ticket.pdf');
  const preview = path.join(outputDir, 'ticket-preview.pdf');
  await Promise.all([writeFile(pdf, outputs.pdf, 'binary'), writeFile(preview, outputs.preview, 'binary')]);
  return { pdf, preview };
}
