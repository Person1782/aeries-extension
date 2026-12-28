const assert = require('node:assert/strict');
const { launch, base } = require('./navigation-fixture.cjs');

(async () => {
  const { context, page, requests, errors } = await launch();
  try {
    const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
    // Instrument only this temporary worker to exercise a slow first read and a failed retry.
    await worker.evaluate(() => {
      const read = self.fetch;
      self.loads = 0;
      self.fetch = async url => {
        self.loads++;
        if (self.fail) throw Error('Test model failure');
        await new Promise(resolve => { self.release = resolve; });
        return read(url);
      };
      self.messages = [];
      chrome.runtime.onMessage.addListener(m => { self.messages.push(m); });
    });
    const input = page.getByRole('combobox', { name: 'Search pages' });
    const list = page.locator('.page-results');
    const options = list.getByRole('option');
    const first = () => options.first().evaluate(n => n.firstChild.textContent);
    const typed = query => input.fill(query);
    const press = key => input.press(key);
    const get = name => worker.evaluate(key => self[key], name);
    const waitForRequests = async count => {
      for (let i = 0; i < 50; i++) {
        if ((await get('messages')).length >= count) return;
        await page.waitForTimeout(20);
      }
      throw Error('Missing worker request ' + count);
    };
    await page.goto(base + 'GradebookSummary.aspx');
    await typed('gradebook');
    assert.equal(await first(), 'Gradebook');
    await press('ArrowDown');
    await press('ArrowDown');
    assert.equal(await input.getAttribute('aria-activedescendant'), 'page-option-1');
    await press('ArrowUp');
    await press('Enter');
    assert.equal((await page.evaluate(() => opened)).length, 1);
    assert.ok(!await list.isVisible());
    await typed('excluded');
    assert.equal(await options.count(), 0);
    await typed('local');
    assert.equal(await first(), 'Local <em>pages</em>');
    assert.equal(await list.locator('em').count(), 0);
    await typed('service hours');
    assert.equal(await options.count(), 1);
    await page.waitForTimeout(220);
    assert.equal(await get('loads'), 0, 'exact and rapidly cancelled queries skip the model');
    await press('Escape');
    assert.equal(await input.getAttribute('aria-expanded'), 'false');
    assert.deepEqual(await page.evaluate(() => portalKeys), []);
    console.log('Keyboard isolation, exact ranking, safe labels, eligibility and deduplication OK');

    await worker.evaluate(() => { self.fail = true; });
    await typed('volunter hours');
    await waitForRequests(1);
    assert.equal(await first(), 'Service Hours');
    await typed('vaccines');
    await waitForRequests(2);
    await list.getByText('No results', { exact: true }).waitFor();
    assert.equal(await options.count(), 0);
    await typed('servce hours');
    await press('Enter');
    assert.equal(await page.evaluate(() => opened.at(-1)), 'Example0.aspx?active=1#menu');
    console.log('Missing model leaves spelling search and native link action usable');

    await worker.evaluate(() => { self.fail = false; });
    await typed('vaccines');
    await waitForRequests(3);
    assert.equal(await list.innerText(), 'Searching pages…');
    await typed('volunteer hours');
    await waitForRequests(4);
    await press('ArrowDown');
    assert.equal(await first(), 'Service Hours');
    assert.equal(await get('loads'), 3, 'two concurrent queries share one model load after two failures');
    await worker.evaluate(async () => { self.release(); await model; });
    await page.waitForTimeout(70);
    assert.equal(await input.getAttribute('aria-activedescendant'), 'page-option-0');
    assert.equal(await options.count(), 1, 'stale vaccines result and duplicate lexical hit must be absent');
    await typed('vaccines');
    assert.equal(await first(), 'Immunizations');
    await options.first().click();
    assert.equal(await page.evaluate(() => opened.length), 3);
    assert.equal(await get('loads'), 3);
    console.log('Real worker, shared lazy initialization, stale response and selection stability OK');

    await typed('telephone');
    await press('ArrowDown');
    assert.equal(await first(), 'Office Telephone');
    await options.nth(1).waitFor();
    assert.equal(await options.nth(1).evaluate(n => n.firstChild.textContent), 'Contacts');
    assert.equal(await input.getAttribute('aria-activedescendant'), 'page-option-0');
    assert.equal(await options.first().getAttribute('aria-selected'), 'true');
    await page.locator('.StudentName').click();
    assert.ok(!await list.isVisible());

    const other = await context.newPage();
    await other.goto(base + 'Dashboard.aspx');
    const otherInput = other.getByRole('combobox', { name: 'Search pages' });
    await otherInput.fill('vaccines');
    await other.getByRole('option', { name: /Immunizations/ }).waitFor({ timeout: 3000 });
    await other.evaluate(() => [...document.querySelectorAll('nav a')]
      .find(n => n.innerText === 'Immunizations').setAttribute('aria-disabled', 'true'));
    await other.locator('.page-results').getByText('No results').waitFor({ timeout: 3000 });
    assert.equal(await get('loads'), 3, 'the second tab reuses the resident model');
    assert.ok(!(await get('messages')).at(-1).names.includes('immunizations'));
    await other.close();
    console.log('Second tab shares weights without sharing an outdated menu');

    const messages = await get('messages');
    assert.ok(messages.every(m => Object.keys(m).sort().join() === 'names,query,type'));
    assert.doesNotMatch(JSON.stringify(messages), /studentname|demo student|custom|example\d|sample course|local </i);
    await typed('Demo Student');
    await page.waitForTimeout(220);
    assert.equal((await get('messages')).length, messages.length);
    await typed('pizza delivery');
    await list.getByText('No results', { exact: true }).waitFor();
    await typed('community service');
    assert.equal(await first(), 'Service Hours');
    await page.evaluate(() => document.querySelectorAll('nav a[href^="Example0."]').forEach(n => n.remove()));
    await options.first().waitFor({ state: 'detached' });
    await press('Enter');
    assert.equal(await page.evaluate(() => opened.length), 3);
    await typed('vaccines');
    assert.equal(await first(), 'Immunizations');
    await page.evaluate(() => document.querySelector('.StudentName').textContent = 'Another example');
    await list.waitFor({ state: 'hidden' });
    await page.locator('.ae').waitFor();
    assert.equal(await input.inputValue(), '');
    console.log('Student and menu change invalidation, message boundaries and stale activation OK');

    for (const width of [320, 480, 770, 800, 1024, 1366]) {
      await page.setViewportSize({ width, height: 768 });
      await typed('grade');
      const rect = await list.boundingBox();
      assert.ok(rect.x >= 0 && rect.x + rect.width <= width, 'Dropdown overflow at ' + width);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Header overflow at ' + width);
    }
    await page.getByRole('button', { name: 'Original', exact: true }).click();
    assert.equal(await input.count(), 0);
    await page.getByRole('button', { name: 'Enhanced', exact: true }).click();
    await input.waitFor();
    await page.goto(base + 'Dashboard.aspx');
    await typed('volunter hours');
    assert.equal(await first(), 'Service Hours');
    await page.evaluate(() => {
      const section = [...document.querySelectorAll('nav a')].find(a => a.innerText === 'Attendance');
      section.setAttribute('href', 'javascript:void(0);');
    });
    await typed('attendance');
    await press('Enter');
    assert.deepEqual(await page.evaluate(() => opened), ['javascript:void(0);']);

    // Fremont's sidebar can be plain containers, with icons embedded in the labels.
    await page.evaluate(() => {
      const sidebar = document.createElement('div');
      sidebar.innerHTML = `<a href="Default.aspx">Dashboard</a>
        <a href="javascript:void(0);">Attendance </a>
        <a href="javascript:void(0);">Medical </a>
        <a href="javascript:void(0);">Grades </a>
        <div hidden><a href="#"> Grades</a><a href="Grades.aspx">Grades</a>
          <a href="Transcripts.aspx">Transcripts</a></div>`;
      sidebar.onclick = document.querySelector('nav').onclick;
      document.querySelector('nav').replaceWith(sidebar);
    });
    await typed('dashboard');
    assert.equal(await first(), 'Dashboard');
    await typed('attendnce');
    assert.equal(await first(), 'Attendance');
    await typed('doctor');
    assert.equal(await first(), 'Medical');
    await typed('excluded');
    assert.equal(await options.count(), 0);
    await typed('transcripts');
    assert.equal(await options.count(), 0);
    await page.evaluate(() => document.querySelector('a[href="Transcripts.aspx"]').parentElement.hidden = false);
    assert.equal(await first(), 'Transcripts');
    await typed('grades');
    assert.equal(await options.filter({ hasText: /^Grades/ }).count(), 1);
    await press('Enter');
    assert.equal(await page.evaluate(() => opened.at(-1)), 'Grades.aspx');
    console.log('Fremont sidebar, section icons, semantic search and nested links OK');

    await page.goto(base + 'Other.aspx');
    assert.equal(await input.count(), 0);
    assert.deepEqual(requests, ['GradebookSummary', 'Dashboard', 'Dashboard', 'Other'].map(name => base + name + '.aspx'));
    assert.deepEqual(errors, []);
    console.log('Responsive layout, original mode, dashboard, page scope and request isolation OK');
  } finally {
    await context.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
