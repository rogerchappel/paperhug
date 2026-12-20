import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const cli = new URL('../src/cli.js', import.meta.url);
const fixture = new URL('../examples/royal-circus-ticket.json', import.meta.url);

test('tickets CLI writes an A4 sheet and a cropped view of the same ticket', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'paperhug-tickets-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const run = () => JSON.parse(execFileSync(process.execPath, [cli.pathname, 'tickets', fixture.pathname, '--out', dir], { encoding: 'utf8' }));
  const result = run();
  const pdf = readFileSync(result.pdf, 'latin1');
  const preview = readFileSync(result.preview, 'latin1');
  assert.match(pdf, /MediaBox \[0 0 595\.28 841\.89\]/);
  assert.match(preview, /MediaBox \[0 0 545 233\]/);
  const ticket = preview.split(' cm\n')[1].split('\nQ\nendstream')[0];
  assert.ok(pdf.includes(ticket));
  for (const text of ['VISION NIGHT', 'QUARTERLY SERIES', '1 JAN 2027', 'FRIDAY', '7:15 - 9:15 PM', 'Marigold Studio Hall', 'ADMIT TWO', 'ATTIRE: SMART CASUAL']) {
    assert.ok(pdf.includes('(' + text + ') Tj'), text);
  }
  assert.deepEqual(run(), result);
  assert.equal(readFileSync(result.pdf, 'latin1'), pdf);
  assert.equal(readFileSync(result.preview, 'latin1'), preview);
});

test('editing the venue leaves the royal artwork and all other details unchanged', async () => {
  const { createTicketPdfs } = await import('../src/tickets.js');
  const draft = JSON.parse(readFileSync(fixture, 'utf8'));
  const first = createTicketPdfs(draft);
  const changed = createTicketPdfs({ ...draft, venue: 'A Different Hall' });
  for (const key of ['pdf', 'preview']) {
    const text = (pdf) => Buffer.from(pdf, 'binary').toString('latin1').split('stream\n')[1];
    const omitVenue = (pdf) => text(pdf).split('\n').filter((line) => !line.includes(' 562 Td ')).join('\n');
    assert.notEqual(text(first[key]), text(changed[key]));
    assert.equal(omitVenue(first[key]), omitVenue(changed[key]));
  }
});

test('tickets validates actual dates, time pairs and known presets before writing', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'paperhug-tickets-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'ticket.json');
  for (const [data, expected] of [
    [{ title: 'A show', date: '2027-02-29' }, /real date/],
    [{ title: 'A show', date: '2027-01-01', endsAt: '21:15' }, /startsAt/],
    [{ title: 'A show', date: '2027-01-01', startsAt: '25:00' }, /HH:MM/],
    [{ title: 'A show', date: '2027-01-01', preset: 'other' }, /royal-circus/],
    [{ title: 'A show', date: '2027-01-01', venue: 'W'.repeat(90) }, /venue/]
  ]) {
    writeFileSync(file, JSON.stringify(data));
    const r = spawnSync(process.execPath, [cli.pathname, 'tickets', file, '--out', dir], { encoding: 'utf8' });
    assert.equal(r.status, 1);
    assert.match(r.stderr, expected);
    assert.throws(() => readFileSync(join(dir, 'ticket.pdf')), { code: 'ENOENT' });
  }
});
