// Run with node --expose-gc tests/navigation-bench.cjs in a Git checkout.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { tmpdir, cpus } = require('node:os');
const { join } = require('node:path');
const { execFileSync } = require('node:child_process');
const { gzipSync } = require('node:zlib');
const { dir, base, launch } = require('./navigation-fixture.cjs');
const { descriptions } = require('../navigation.js');
const semanticIndex = require('../semantic.js');
const baseline = '79a1b23af4bc76aba439d0c7408589c8630a55c0';
const scratch = fs.mkdtempSync(join(tmpdir(), 'aeries-navigation-'));
const times = {};
function sample(key, ms) {
  (times[key] ??= []).push(ms);
}

function prepare(feature) {
  const folder = join(scratch, feature ? 'enhanced' : 'baseline');
  fs.mkdirSync(folder);
  const get = file => feature ? fs.readFileSync(join(dir, file)) :
    execFileSync('git', ['show', baseline + ':' + file], { cwd: dir });
  const manifest = JSON.parse(get('manifest.json'));
  const scripts = manifest.content_scripts[0].js;
  const files = [...scripts, 'gradebook.css'];
  if (feature) {
    fs.mkdirSync(join(folder, 'model'));
    files.push('semantic.js', 'search-worker.js', 'model/potion.bin');
  }
  for (const file of files) fs.writeFileSync(join(folder, file), get(file));
  // Identical instrumentation in both temporary copies, after view.js, before content.js.
  scripts.splice(scripts.indexOf('content.js'), 0, 'measure.js');
  fs.writeFileSync(join(folder, 'manifest.json'), JSON.stringify(manifest));
  fs.writeFileSync(join(folder, 'measure.js'), `
    const mount = GradeView.mount;
    GradeView.mount = function(root, env) {
      const result = mount(root, env);
      const ready = performance.now();
      const field = root.querySelector('.page-search input');
      if (field) {
        field.focus();
        field.value = 'servce hours';
        field.dispatchEvent(new Event('input'));
        if (!root.querySelector('#page-list [role=option]')) throw Error('Spelling search failed');
        root.dataset.usable = performance.now();
        field.value = '';
        field.blur();
      }
      root.dataset.ready = ready;
      return result;
    };`);
  return folder;
}

async function endToEnd(page) {
  const latency = await page.locator('.page-search input').evaluate(input => new Promise(resolve => {
    input.value = '';
    input.focus();
    const list = input.parentNode.querySelector('[role=listbox]');
    const start = performance.now();
    const observer = new MutationObserver(() => {
      if (list.textContent.includes('Immunizations')) {
        observer.disconnect();
        resolve(performance.now() - start);
      }
    });
    observer.observe(list, { childList: true });
    input.value = 'vaccines';
    input.dispatchEvent(new Event('input'));
    setTimeout(() => resolve(-1), 3000);
  }));
  assert.ok(latency > 0);
  return latency;
}

async function trial(path, feature) {
  const { page, context } = await launch(path);
  try {
    for (let i = 0; i < 4; i++) {
      await page.goto(base + 'GradebookSummary.aspx');
      const data = await page.locator('.ae[data-ready]').evaluate(el => ({ ...el.dataset }));
      const visit = i ? 'repeat' : 'first';
      sample((feature ? 'feature' : 'baseline') + ' mount ' + visit, +data.ready);
      if (feature) sample('first spelling result ' + visit, +data.usable);
    }
    if (!feature) return;
    const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
    await worker.evaluate(() => {
      if (model) throw Error('Model loaded during ordinary search');
      const original = load;
      self.load = async () => {
        const start = performance.now();
        const rank = await original();
        self.cold = performance.now() - start;
        return (query, names) => {
          const start = performance.now();
          const matches = rank(query, names);
          self.indexMs ??= performance.now() - start;
          return matches;
        };
      };
    });
    sample('cold query including debounce + UI', await endToEnd(page));
    const metrics = await worker.evaluate(async () => {
      const rank = await model;
      const names = [...Navigation.descriptions.keys()];
      const end = performance.now();
      // Batch sub-millisecond work to reduce clock quantization.
      for (let i = 0; i < 1000; i++) await (model ??= load());
      const cached = performance.now();
      const queries = ['telephone', 'medical records', 'vaccines', 'donate time', 'zxqvktp'];
      for (let i = 0; i < 1000; i++) rank(queries[i % queries.length], names);
      return [self.cold, self.indexMs, (cached - end) / 1000, (performance.now() - cached) / 1000];
    });
    ['model cold', 'initial index and query', 'resident lookup', 'resident query'].forEach((key, i) =>
      sample(key, metrics[i]));
    const typing = await page.locator('.page-search input').evaluate(input => {
      input.focus();
      const list = input.parentNode.querySelector('[role=listbox]');
      const times = [];
      for (let i = 0; i < 120; i++) {
        const then = performance.now();
        input.value = 'volunter hours'.slice(0, i % 14 + 1);
        input.dispatchEvent(new Event('input'));
        list.getBoundingClientRect(); // Include synchronous layout.
        times.push(performance.now() - then);
      }
      input.blur();
      return times;
    });
    typing.forEach(ms => sample('input + layout', ms));
    sample('resident query including debounce + UI', await endToEnd(page));
    return context.browser().version();
  } finally { await context.close(); }
}

function size() {
  const weights = fs.readFileSync(join(dir, 'model/potion.bin'));
  console.log('Model bytes', weights.length, 'gzip', gzipSync(weights).length);
  if (!global.gc) return;
  const used = () => {
    global.gc();
    const { heapUsed, arrayBuffers } = process.memoryUsage();
    return heapUsed + arrayBuffers;
  };
  const before = used();
  const rank = semanticIndex(weights.buffer.slice(weights.byteOffset, weights.byteOffset + weights.length), descriptions);
  rank('vaccines', [...descriptions.keys()]);
  console.log('Node heap + ArrayBuffer increase after GC, bytes', used() - before);
  assert.equal(rank('telephone', ['contacts'])[0], 'contacts');
}

(async () => {
  try {
    size();
    const dirs = [prepare(false), prepare(true)];
    let version;
    for (let i = 0; i < 8; i++) {
      for (const feature of [i % 2, 1 - i % 2]) version = (await trial(dirs[feature], feature)) || version;
    }
    console.log(cpus()[0].model, process.version, 'Chromium', version);
    for (const [key, samples] of Object.entries(times)) {
      samples.sort((a, b) => a - b);
      const percentile = p => samples[Math.ceil(samples.length * p) - 1].toFixed(4);
      console.log(key, 'n=' + samples.length, 'median', percentile(.5), 'p95', percentile(.95), 'ms');
    }
  } finally { fs.rmSync(scratch, { recursive: true, force: true }); }
})().catch(e => { console.error(e); process.exitCode = 1; });
