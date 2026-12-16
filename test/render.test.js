import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { buildPrompts, createProject, defaultMessage, findOccasion, findStyle, renderProject } from '../src/index.js';

test('renders a two-page A4 card PDF and prompt artifacts', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'paperhug-'));
  try {
    const occasion = await findOccasion('mothers-day');
    const style = await findStyle('warm-watercolour');
    const prompts = buildPrompts({ occasion, style, recipient: 'Mum', sender: 'Roger', messageBrief: 'warm' });
    const project = createProject({
      occasion,
      style,
      recipient: 'Mum',
      sender: 'Roger',
      messageBrief: 'warm',
      provider: 'none',
      references: [],
      prompts,
      message: defaultMessage({ occasion, recipient: 'Mum', sender: 'Roger', messageBrief: 'warm' })
    });
    await renderProject(project, dir);
    const pdf = await readFile(path.join(dir, 'card.pdf'), 'utf8');
    assert.match(pdf, /^%PDF-1\.4/);
    assert.match(pdf, /\/Count 2/);
    assert.match(pdf, /\/MediaBox \[0 0 841\.89 595\.28\]/);
    assert.doesNotMatch(pdf, /Artwork prompt:/);
    assert.equal(project.layout.id, 'a4-landscape-fold-half');
    assert.equal(project.outputs.cardPdf, 'card.pdf');
    assert.match(await readFile(path.join(dir, 'prompts', 'image-prompt.txt'), 'utf8'), /Mother/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('renders title-free covers and styled inside fonts', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'paperhug-title-free-'));
  try {
    const occasion = await findOccasion('custom');
    const style = await findStyle('warm-watercolour');
    const prompts = buildPrompts({
      occasion,
      style,
      recipient: 'Mum and Dad',
      sender: 'Roger',
      messageBrief: 'alpine mountains, escaping to a new cabin together',
      coverTitle: false
    });
    const project = createProject({
      occasion,
      style,
      recipient: 'Mum and Dad',
      sender: 'Roger',
      messageBrief: 'alpine mountains, escaping to a new cabin together',
      provider: 'none',
      references: [],
      prompts,
      coverTitle: false,
      insideStyle: 'typewriter',
      message: defaultMessage({
        occasion,
        recipient: 'Mum and Dad',
        sender: 'Roger',
        messageBrief: 'alpine mountains, escaping to a new cabin together'
      })
    });

    await renderProject(project, dir);
    const pdf = await readFile(path.join(dir, 'card.pdf'), 'utf8');
    const preview = await readFile(path.join(dir, 'preview.svg'), 'utf8');
    assert.match(pdf, /\/BaseFont \/Courier-Oblique/);
    assert.doesNotMatch(pdf, /For You/);
    assert.doesNotMatch(pdf, /from Roger/);
    assert.doesNotMatch(preview, /For You/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('softens generated artwork edges with a white frame', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'paperhug-artwork-fade-'));
  try {
    const occasion = await findOccasion('custom');
    const style = await findStyle('warm-watercolour');
    const prompts = buildPrompts({
      occasion,
      style,
      recipient: 'Mum and Dad',
      sender: 'Roger',
      messageBrief: 'alpine mountains',
      coverTitle: false
    });
    await mkdir(path.join(dir, 'assets'), { recursive: true });
    await writeFile(path.join(dir, 'assets', 'front.jpg'), 'fake-jpeg-bytes');

    const project = createProject({
      occasion,
      style,
      recipient: 'Mum and Dad',
      sender: 'Roger',
      messageBrief: 'alpine mountains',
      provider: 'openai',
      references: [],
      prompts,
      coverTitle: 'Happy Cabin',
      message: defaultMessage({ occasion, recipient: 'Mum and Dad', sender: 'Roger', messageBrief: 'alpine mountains' })
    });
    project.artwork = { path: 'assets/front.jpg', width: 1024, height: 1536 };

    await renderProject(project, dir);
    const pdf = await readFile(path.join(dir, 'card.pdf'), 'utf8');
    assert.match(pdf, /\/Im1 Do/);
    assert.match(pdf, /22 w/);
    assert.match(pdf, /1 1 1 RG/);
    assert.doesNotMatch(pdf, /Happy Cabin/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('places inside artwork on the inside-left panel without stretching it', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'paperhug-inside-artwork-'));
  try {
    const occasion = await findOccasion('birthday');
    const style = await findStyle('warm-watercolour');
    const prompts = buildPrompts({ occasion, style, recipient: 'Dad', sender: 'Sam', messageBrief: 'funny' });
    const project = createProject({
      occasion,
      style,
      recipient: 'Dad',
      sender: 'Sam',
      messageBrief: 'funny',
      provider: 'none',
      references: [],
      prompts,
      message: 'Happy birthday, Dad!'
    });
    await mkdir(path.join(dir, 'assets'), { recursive: true });
    await writeFile(path.join(dir, 'assets', 'inside.jpg'), 'fake-inside-jpeg');
    project.insideArtwork = { path: 'assets/inside.jpg', width: 1600, height: 900 };

    await renderProject(project, dir);
    const inside = await readFile(path.join(dir, 'back.pdf'), 'utf8');
    assert.match(inside, /\/Im2 Do/);
    assert.match(inside, /fake-inside-jpeg/);
    assert.match(inside, /Happy birthday, Dad!/);
    // A wide image fills the panel width (308.94) and keeps its 16:9 shape.
    const [, width, height, x] = inside.match(/([\d.]+) 0 0 ([\d.]+) ([\d.]+) [\d.]+ cm \/Im2 Do/).map(Number);
    assert.equal(width.toFixed(2), '308.94');
    assert.ok(Math.abs(width / height - 16 / 9) < 0.01);
    assert.ok(x + width <= 841.89 / 2, 'stays on the inside-left panel');

    const card = await readFile(path.join(dir, 'card.pdf'), 'utf8');
    assert.match(card, /\/Im2 Do/);
    assert.doesNotMatch(card, /\/Im1 Do/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('keeps dashes, curly quotes and accents in card text', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'paperhug-winansi-'));
  try {
    const occasion = await findOccasion('birthday');
    const style = await findStyle('warm-watercolour');
    const prompts = buildPrompts({ occasion, style, recipient: 'Zoë', sender: 'Sam', messageBrief: 'warm' });
    const project = createProject({
      occasion,
      style,
      recipient: 'Zoë',
      sender: 'Sam',
      messageBrief: 'warm',
      provider: 'none',
      references: [],
      prompts,
      message: 'To Zoë — it’s “your” day (and mine) 🎉'
    });
    await renderProject(project, dir);
    const inside = await readFile(path.join(dir, 'back.pdf'), 'latin1');
    assert.match(inside, /\/Encoding \/WinAnsiEncoding/);
    assert.ok(inside.includes('To Zo\\353 \\227 it\\222s \\223your\\224 day \\(and mine\\)'), 'WinAnsi octal escapes');
    assert.doesNotMatch(inside, /[\u0014\u0019\u001c\u001d]/, 'no control characters from truncated code points');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('places back artwork on the outside-left panel above the sender line', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'paperhug-back-artwork-'));
  try {
    const occasion = await findOccasion('birthday');
    const style = await findStyle('warm-watercolour');
    const prompts = buildPrompts({ occasion, style, recipient: 'Dad', sender: 'Sam', messageBrief: 'warm' });
    const project = createProject({
      occasion,
      style,
      recipient: 'Dad',
      sender: 'Sam',
      messageBrief: 'warm',
      provider: 'none',
      references: [],
      prompts,
      message: 'Happy birthday!'
    });
    await mkdir(path.join(dir, 'assets'), { recursive: true });
    await writeFile(path.join(dir, 'assets', 'back.jpg'), 'fake-back-jpeg');
    project.backArtwork = { path: 'assets/back.jpg', width: 1000, height: 1000 };

    await renderProject(project, dir);
    const outside = await readFile(path.join(dir, 'front.pdf'), 'utf8');
    assert.match(outside, /fake-back-jpeg/);
    const [, width, height, x, y] = outside.match(/([\d.]+) 0 0 ([\d.]+) ([\d.]+) ([\d.]+) cm \/Im3 Do/).map(Number);
    assert.ok(Math.abs(width - height) < 0.01, 'square image stays square');
    assert.ok(x >= 56 && x + width <= 841.89 / 2 - 56, 'inside the outside-left panel');
    assert.ok(y >= 104, 'above the Made with love line');
    assert.match(outside, /Made with love/);
    assert.doesNotMatch(await readFile(path.join(dir, 'back.pdf'), 'utf8'), /\/Im3 Do/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
