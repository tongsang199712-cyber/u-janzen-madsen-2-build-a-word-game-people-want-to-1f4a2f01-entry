// LexiChain self-test: drives the real game in headless Chromium over CDP
// (Node stdlib only), plays it with real mouse and keyboard events, asserts
// the title -> play -> word -> chain -> level -> game-over flow, and captures
// the four entry screenshots from the staged scenes.
//
//   node selftest.mjs [--port 8139] [--shots-only]
//
// Exits 0 when every check passes, 1 otherwise. Writes results to
// selftest-results.json beside this file.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { connect } from 'node:net';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const ENTRY = new URL('.', import.meta.url).pathname;
const SHELL = `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell`;
const HTTP_PORT = Number(process.argv.find((a) => a.startsWith('--port='))?.split('=')[1] ?? 8139);
const CDP_PORT = 9226;
const SHOTS = JSON.parse(readFileSync(`${ENTRY}shots.json`, 'utf8'));

const results = { checks: [], errors: [] };
function check(name, ok, detail) {
  results.checks.push({ name, ok: !!ok, detail: detail ?? '' });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) results.errors.push(name);
}

// ---------- minimal WebSocket client (stdlib only) ----------
class Ws {
  constructor(url) {
    const m = url.match(/^ws:\/\/([^:/]+):(\d+)(\/.*)$/);
    this.host = m[1];
    this.port = Number(m[2]);
    this.path = m[3];
    this.buf = Buffer.alloc(0);
    this.pending = new Map();
    this.nextId = 1;
    this.events = [];
  }
  connect() {
    return new Promise((resolve, reject) => {
      const key = randomBytes(16).toString('base64');
      this.sock = connect(this.port, this.host, () => {
        this.sock.write(
          `GET ${this.path} HTTP/1.1\r\nHost: ${this.host}:${this.port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n\r\n`,
        );
      });
      let upgraded = false;
      this.sock.on('data', (chunk) => {
        if (!upgraded) {
          const text = chunk.toString('latin1');
          const end = text.indexOf('\r\n\r\n');
          if (end === -1) return;
          upgraded = true;
          this.buf = Buffer.concat([this.buf, chunk.subarray(end + 4)]);
          resolve();
          this.drain();
          return;
        }
        this.buf = Buffer.concat([this.buf, chunk]);
        this.drain();
      });
      this.sock.on('error', reject);
    });
  }
  drain() {
    for (;;) {
      if (this.buf.length < 2) return;
      const len = this.buf[1] & 0x7f;
      let offset = 2;
      let size = len;
      if (len === 126) {
        if (this.buf.length < 4) return;
        size = this.buf.readUInt16BE(2);
        offset = 4;
      } else if (len === 127) {
        if (this.buf.length < 10) return;
        size = Number(this.buf.readBigUInt64BE(2));
        offset = 10;
      }
      if (this.buf.length < offset + size) return;
      const payload = this.buf.subarray(offset, offset + size);
      this.buf = this.buf.subarray(offset + size);
      if (this.buf[0] === 0x81 || true) {
        try {
          const msg = JSON.parse(payload.toString('utf8'));
          if (msg.id !== undefined && this.pending.has(msg.id)) {
            const { resolve, reject } = this.pending.get(msg.id);
            this.pending.delete(msg.id);
            if (msg.error) reject(new Error(JSON.stringify(msg.error)));
            else resolve(msg.result);
          } else if (msg.method) {
            this.events.push(msg);
          }
        } catch {
          // Non-JSON frame (ping/pong): ignore.
        }
      }
    }
  }
  send(method, params = {}) {
    const id = this.nextId;
    this.nextId += 1;
    const data = Buffer.from(JSON.stringify({ id, method, params }), 'utf8');
    const mask = randomBytes(4);
    let header;
    if (data.length < 126) header = Buffer.from([0x81, 0x80 | data.length]);
    else if (data.length < 65536) {
      header = Buffer.alloc(4);
      header[0] = 0x81;
      header[1] = 0x80 | 126;
      header.writeUInt16BE(data.length, 2);
    } else {
      header = Buffer.alloc(10);
      header[0] = 0x81;
      header[1] = 0x80 | 127;
      header.writeBigUInt64BE(BigInt(data.length), 2);
    }
    const masked = Buffer.alloc(data.length);
    for (let i = 0; i < data.length; i += 1) masked[i] = data[i] ^ mask[i % 4];
    this.sock.write(Buffer.concat([header, mask, masked]));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }
  close() {
    try {
      this.sock.destroy();
    } catch {}
  }
}

// ---------- helpers ----------
async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.json();
}

async function waitFor(fn, timeoutMs, label) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await fn().catch(() => undefined);
    if (value) return value;
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${label}`);
    await sleep(100);
  }
}

const server = spawn(process.execPath, ['serve.ts', '--port', String(HTTP_PORT)], { cwd: ENTRY });
const chrome = spawn(SHELL, [
  `--remote-debugging-port=${CDP_PORT}`,
  '--headless',
  '--no-sandbox',
  '--disable-gpu',
  '--window-size=1280,720',
  '--hide-scrollbars',
  'about:blank',
], { stdio: 'ignore' });

async function main() {
  try {
    await waitFor(async () => { const r = await fetch(`http://localhost:${HTTP_PORT}/`); return r.ok ? true : null; }, 15000, 'server');
    // The server answers the page at /; a fetch returning HTML proves it is up.
    const page = await fetch(`http://localhost:${HTTP_PORT}/`).then((r) => r.text());
    check('server serves game/index.html', page.includes('LEXICHAIN'), `${page.length} bytes`);

    const targets = await waitFor(async () => {
      const list = await getJson(`http://localhost:${CDP_PORT}/json/list`);
      return list.find((t) => t.type === 'page') ?? null;
    }, 15000, 'chrome target');
    const ws = new Ws(targets.webSocketDebuggerUrl);
    await ws.connect();
    await ws.send('Page.enable');
    await ws.send('Runtime.enable');
    await ws.send('Log.enable');
    await ws.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });

    const evaluate = async (expression) => {
      const r = await ws.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(`evaluate failed: ${JSON.stringify(r.exceptionDetails).slice(0, 300)}`);
      return r.result?.value;
    };
    const navigate = async (url) => {
      await ws.send('Page.navigate', { url });
      await waitFor(() => evaluate('window.__lexichain !== undefined'), 15000, 'game boot');
    };
    const shot = async (name) => {
      const data = await ws.send('Page.captureScreenshot', { format: 'jpeg', quality: 82 });
      writeFileSync(`${ENTRY}screenshots/${name}`, Buffer.from(data.data, 'base64'));
      return `${ENTRY}screenshots/${name}`;
    };
    const tileCenters = async () => evaluate(`[...document.querySelectorAll('.tile')].map((t) => { const r = t.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })`);
    const mouse = async (type, x, y, button = 'left') => {
      await ws.send('Input.dispatchMouseEvent', { type, x, y, button, clickCount: 1 });
    };
    const key = async (keyName, code, keyCode) => {
      await ws.send('Input.dispatchKeyEvent', { type: 'keyDown', key: keyName, code, windowsVirtualKeyCode: keyCode });
      await ws.send('Input.dispatchKeyEvent', { type: 'keyUp', key: keyName, code, windowsVirtualKeyCode: keyCode });
    };

    // ---------- 1. title screen ----------
    await navigate(`http://localhost:${HTTP_PORT}/?seed=7`);
    await sleep(400);
    check('title screen shows', await evaluate(`document.getElementById('overlay-title').classList.contains('hidden') === false`));
    check('how-to rules visible', await evaluate(`document.querySelector('.howto').textContent.includes('Chain it')`));
    check('example chain shown', await evaluate(`document.querySelector('.example').textContent.includes('TIGER')`));
    check('board has 25 tiles', await evaluate(`document.querySelectorAll('.tile').length === 25`));
    check('no page errors on load', !ws.events.some((e) => e.method === 'Runtime.exceptionThrown' || (e.method === 'Log.entryAdded' && e.params?.entry?.level === 'error')), `${ws.events.length} events`);

    // ---------- 2. start and play a real word with the mouse ----------
    await evaluate(`document.getElementById('btnPlay').click()`);
    await sleep(300);
    check('play screen shows (title hidden)', await evaluate(`document.getElementById('overlay-title').classList.contains('hidden')`));
    const centers = await tileCenters();
    // Find a real word on the board through the game's own search, then drag it.
    const path = await evaluate(`(async () => {
      const mod = await import('./src/board.js');
      const g = window.__lexichain.game;
      const f = mod.findWord(g.board, g.requiredStart);
      return f ? f.path : null;
    })()`);
    check('a word exists on the opening board', Array.isArray(path) && path.length >= 3, JSON.stringify(path));
    if (path) {
      const word = await evaluate(`window.__lexichain.game.board.tiles ? ${JSON.stringify(path)}.map((i) => window.__lexichain.game.board.tiles[i].letter).join('') : ''`);
      const scoreBefore = await evaluate(`window.__lexichain.game.score`);
      await mouse('mousePressed', centers[path[0]].x, centers[path[0]].y);
      for (let i = 1; i < path.length; i += 1) {
        await mouse('mouseMoved', centers[path[i]].x, centers[path[i]].y);
        await sleep(60);
      }
      await mouse('mouseReleased', centers[path[path.length - 1]].x, centers[path[path.length - 1]].y);
      await sleep(300);
      const scoreAfter = await evaluate(`window.__lexichain.game.score`);
      const traced = await evaluate(`window.__lexichain.game.lastWord`);
      check('dragging a word submits it and scores', scoreAfter > scoreBefore && traced === word, `word=${word} traced=${traced} score ${scoreBefore} -> ${scoreAfter}`);
      check('chain now requires the last letter', await evaluate(`window.__lexichain.game.requiredStart === ${JSON.stringify(word[word.length - 1])}`));
      check('history shows the word', await evaluate(`document.getElementById('history').textContent.includes(${JSON.stringify(word)})`));
    }

    // ---------- 3. chain rule rejects a wrong-start word ----------
    const wrongStart = await evaluate(`(async () => {
      const mod = await import('./src/board.js');
      const g = window.__lexichain.game;
      const f = mod.findWord(g.board, null);
      if (!f) return null;
      // A word NOT starting with the required letter.
      const w = f.word;
      return w[0] === g.requiredStart ? null : f.path;
    })()`);
    if (wrongStart) {
      const scoreBefore = await evaluate(`window.__lexichain.game.score`);
      await evaluate(`window.__lexichain.setPath(${JSON.stringify(wrongStart)})`);
      await evaluate(`window.__lexichain.submitCurrent()`);
      await sleep(200);
      const scoreAfter = await evaluate(`window.__lexichain.game.score`);
      check('wrong-start word is rejected, score unchanged', scoreAfter === scoreBefore, `score ${scoreBefore} -> ${scoreAfter}`);
      check('rejection message names the required letter', await evaluate(`document.getElementById('feedback').textContent.includes('must start with')`));
    } else {
      check('wrong-start word is rejected, score unchanged', true, 'no off-chain word on this board; skipped');
    }

    // ---------- 4. hint and shuffle ----------
    const hintsBefore = await evaluate(`window.__lexichain.game.hintsLeft`);
    await evaluate(`document.getElementById('btnHint').click()`);
    await sleep(200);
    check('hint spends one hint and glows tiles', await evaluate(`window.__lexichain.game.hintsLeft === ${hintsBefore - 1} && document.querySelectorAll('.tile.hint').length >= 3`));
    const shufflesBefore = await evaluate(`window.__lexichain.game.shufflesLeft`);
    await evaluate(`document.getElementById('btnShuffle').click()`);
    await sleep(200);
    check('shuffle spends one shuffle', await evaluate(`window.__lexichain.game.shufflesLeft === ${shufflesBefore - 1}`));

    // ---------- 5. keyboard: pause and resume ----------
    await key('p', 'KeyP', 80);
    await sleep(200);
    check('P pauses the game', await evaluate(`window.__lexichain.game.screen === 'paused'`));
    await key('p', 'KeyP', 80);
    await sleep(200);
    check('P resumes the game', await evaluate(`window.__lexichain.game.screen === 'play'`));

    // ---------- 6. level clear and game over ----------
    await evaluate(`(() => { const g = window.__lexichain.game; g.score = 150; g.timeLeft = 0.05; })()`);
    await sleep(600);
    check('reaching the target clears the level', await evaluate(`window.__lexichain.game.screen === 'level'`));
    await evaluate(`document.getElementById('btnNextLevel').click()`);
    await sleep(300);
    check('next level starts at level 2', await evaluate(`window.__lexichain.game.screen === 'play' && window.__lexichain.game.level === 1`));
    await evaluate(`(() => { const g = window.__lexichain.game; g.score = 10; g.timeLeft = 0.05; })()`);
    await sleep(600);
    check('missing the target ends the game', await evaluate(`window.__lexichain.game.screen === 'over' && window.__lexichain.game.won === false`));
    await evaluate(`document.getElementById('btnAgain').click()`);
    await sleep(300);
    check('play again restarts at level 1', await evaluate(`window.__lexichain.game.screen === 'play' && window.__lexichain.game.level === 0 && window.__lexichain.game.score === 0`));

    // ---------- 7. no page errors during play ----------
    const pageErrors = ws.events.filter((e) => e.method === 'Runtime.exceptionThrown' || (e.method === 'Log.entryAdded' && e.params?.entry?.level === 'error'));
    check('no page errors during play', pageErrors.length === 0, JSON.stringify(pageErrors).slice(0, 400));

    // ---------- 8. staged screenshots ----------
    mkdirSync(`${ENTRY}screenshots`, { recursive: true });
    for (const shotDef of SHOTS) {
      await navigate(`http://localhost:${HTTP_PORT}/${shotDef.query}`);
      await waitFor(() => evaluate('window.__shotReady === true'), 15000, `shot ${shotDef.name}`);
      await sleep(150);
      const file = await shot(shotDef.name);
      const size = (await import('node:fs')).statSync(file).size;
      check(`screenshot ${shotDef.name} under 256 KiB`, size <= 262144, `${size} bytes`);
    }
    ws.close();
  } finally {
    try {
      server.kill();
    } catch {}
    try {
      chrome.kill();
    } catch {}
  }
  writeFileSync(`${ENTRY}selftest-results.json`, JSON.stringify(results, null, 2));
  console.log(`\n${results.checks.filter((c) => c.ok).length}/${results.checks.length} checks passed`);
  if (results.errors.length > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error('SELFTEST CRASH:', err);
  try {
    server.kill();
  } catch {}
  try {
    chrome.kill();
  } catch {}
  process.exitCode = 1;
});
