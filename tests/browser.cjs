// Runs in a disposable browser profile. All district requests are intercepted here.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const dir = resolve(__dirname, '..');
const base = 'https://fremontusd.aeries.net/student/';
const select = `<select id="ctl00_MainContent_subGBS_dlGN"><option value="1">&lt;&lt; P1 - English 1-A- Fall 8/11/2026 - 12/18/2026 &gt;&gt;</option><option value="2">2 - Math - Fall 8/11/2026 - 12/18/2026</option></select>`;
const student = '<span class="StudentName">Sample student</span>';
// Only the native page container gets the space beside the sidebar.
const main = body =>
  `<!doctype html><meta charset="UTF-8"><style>body{margin:0}nav{width:min(230px,20vw)}#AeriesFullPageContent{flex:1;min-width:0}</style>
   <section style="display:flex"><nav>${student}</nav><div id="AeriesFullPageContent">${body}</div></section>`;
function summary(blank) {
  return main(
    ['A (90%)', '(85%)', 'B+', '0%', '', 'F (−2.5%)']
      .map(
        (score, i) => `<table>
   <tr><td></td><td></td><td></td><td>Fall</td><td>P${i + 1}</td></tr>
   <tr><td><div class="CardWithPeriod"><div class="TextHeading">${['English 1-A', 'Math', 'History', 'Physics', 'Test', 'Art'][i]}</div>
    ${i === 3 ? '* ' : ''}Example, Teacher <span class="RightSide">${blank ? '' : score}</span><span class="footer">Missing: 0</span></div></td></tr></table>`
      )
      .join('')
  );
}
function transcript() {
  const row = (id, cells) => `<tr id="ctl00_subHIS_rptHistories_ctl00_${id}">${cells.map(value =>
    `<td><span>${value}</span></td>`).join('')}</tr>`;
  return main(`<div id="ctl00_MainContent_subHIS_Histories_UpdatePanel"><table>
    ${row('ReadRow_0', ['History'])}
    ${row('trHeader', ['Schl', 'Year', 'Tm', 'Gr', 'Crs ID', 'RT', 'Mark', 'Atmp', 'Comp'])}
    ${row('ReadRow_1', [1, '2023–24', 2, '08', 0, '', 'A', 10, 10])}
    ${row('ReadRow_2', [1, '2024–25', 1, '09', 1, '&nbsp;', 'B+', 5, 5])}
    ${row('ReadRow_3', [1, '2024–25', 1, '09', 2, '', 'A−', 2.5, 2.5])}
    ${row('ReadRow_4', [1, '2024–25', 1, '09', 3, 'N', 'D', 5, 0])}
    <tr id="ctl00_subHIS_rptHistories_ctl00_ReadRow_7">
      <td></td><td id="ctl00_subHIS_rptHistories_ctl00_tdReadRow_7" colspan="18">Section controls</td>
    </tr></table><table>
    ${row('trHeader', ['Mark', 'Gr', 'Year', 'Tm', 'Atmp', 'RT', 'Comp'])}
    ${row('ReadRow_5', ['F', 10, '2025–26', 'Fall', 5, 'R', 0])}
    ${row('ReadRow_6', ['P', 10, '2025–26', 'Fall', 5, '', 5])}
    </table></div>`);
}
function detail(changed = false) {
  const score = changed ? 95 : 90;
  return main(`<div id="ctl00_MainContent_subGBS_upEverything">${select}
   <span id="ctl00_MainContent_subGBS_lblTeacherName">Example, Teacher</span>
   <div id="ctl00_MainContent_subGBS_assignmentsView">
   <table><tr><th>Category</th><th>Perc</th><th>Points</th><th>Max</th><th>Perc</th><th>Mark</th></tr>
   <tr><td>Essays</td><td>100%</td><td>${score}</td><td>100</td><td>${score}%</td><td>A</td></tr>
   <tr><td>Total</td><td></td><td>${score}</td><td>100</td><td>${score}%</td><td>A</td></tr></table>
   <div class="Card"><div class="TextHeading">1 - Essay &lt;img onerror=abc&gt;</div><div class="TextSubSectionCategory">Essays</div>
   <div class="InlineData">Due Date: 12/15/2026</div><div class="InlineData">Date Completed: 12/14/2026</div>
   <div class="RightSide">Score<div>${score} / 100</div><div>Complete ${score} / 100</div>${score}%</div></div>
   ${changed ? '<div class="Card"><div class="TextHeading">2 - New work</div><div class="TextSubSectionCategory">Essays</div><div class="RightSide">Score<div> / 20</div><div>Complete 0 / 20</div>0%</div></div><div class="Card"><div class="TextHeading">3 - Reading log</div><div class="TextSubSectionCategory">Essays</div><div class="RightSide">Score<div> / 5</div></div></div>' : ''}
   </div></div>`);
}
(async () => {
  const browser = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    args: ['--disable-extensions-except=' + dir, '--load-extension=' + dir],
    viewport: { width: 1366, height: 768 },
  });
  const errors = [],
    requests = [];
  let changed = false,
    blank = false,
    unsupported = false;
  try {
    await browser.route(/^https?:/, route => {
      const { pathname } = new URL(route.request().url());
      requests.push(route.request().method() + ' ' + pathname);
      if (route.request().url() === base + 'Transcripts.aspx')
        return route.fulfill({ contentType: 'text/html', body: transcript() });
      const body = pathname.includes('Dashboard')
        ? main(`<h2>Classes</h2><div class="classesSection"><div style="height:900px">Dashboard fallback</div></div>
            <aside style="position:absolute">Calendar</aside>
            <script>
              const classes = document.querySelector('.classesSection');
              // A dashboard widget may intercept native drag gestures.
              classes.addEventListener('dragstart', e => e.preventDefault());
              function layout() { document.querySelector('aside').style.top = classes.getBoundingClientRect().bottom + 'px'; }
              addEventListener('resize', layout);
              layout();
            </script>`)
        : pathname.includes('Summary')
          ? summary(blank)
          : pathname.includes('Details')
            ? unsupported
              ? detail().replace('Points', 'Summative Pts')
              : detail(changed)
            : main('Sign in');
      return route.fulfill({ contentType: 'text/html', body });
    });
    const p = browser.pages()[0];
    p.setDefaultTimeout(3500);
    p.on('pageerror', err => errors.push(err.message));
    const click = name => p.getByRole('button', { name, exact: true }).first().click();
    const text = s => p.locator(s).first().innerText();
    const goto = async page => p.goto(base + page + '.aspx');
    async function checkWidth() {
      for (const width of [1512, 1280, 1024, 800, 480, 400, 1366]) {
        await p.setViewportSize({ width, height: 768 });
        const { x, width: panel } = await p.locator('.ae').boundingBox();
        assert.equal(x, (await p.locator('nav').boundingBox()).width);
        assert.equal(x + panel, width, 'Gradebook must fill the space beside the sidebar');
      }
    }
    await goto('LoginParent');
    assert.equal(await p.locator('#aeries-enhanced').count(), 0);
    await goto('Dashboard');
    const summaries = () => requests.filter(req => req.includes('GradebookSummary')).length;
    const transcripts = () => requests.filter(req => req === 'GET /student/Transcripts.aspx').length;
    await click('Keep original');
    assert.equal(transcripts(), 0);
    assert.equal(summaries(), 0);
    assert.equal(await p.locator('#aeries-enhanced').count(), 0);
    await p.reload();
    await click('Enable Aeries Enhanced');
    await p.locator('.course').first().waitFor();
    assert.equal(summaries(), 1);
    await checkWidth();
    assert.equal(await p.locator('.course').count(), 6);
    assert.equal(await p.locator('.subject').count(), 0);
    const accent = el => el.evaluate(n => getComputedStyle(n).getPropertyValue('--course').trim());
    const courseRow = i => p.locator('.course').nth(i);
    assert.deepEqual(await courseRow(3).locator('.details span').allTextContents(), ['Period 4', 'Example, Teacher']);
    const choose = async (page, name) => {
      await page.getByRole('button', { name: 'Settings', exact: true }).click();
      await page.getByText(name, { exact: true }).click();
    };
    assert.equal(await accent(courseRow(0)), '#3169d9');
    assert.equal(await accent(courseRow(1)), '#d93c4a');
    assert.equal(await accent(courseRow(2)), '#eb8023');
    assert.equal(await accent(courseRow(3)), '#179358');
    await choose(p, 'Class colors');
    await click('Purple');
    await click('Close');
    assert.equal(await accent(courseRow(0)), '#894dce');
    for (const mode of ['Original', 'Enhanced', 'Original', 'Enhanced']) {
      await click(mode);
      await p.waitForFunction(() =>
        Math.abs(document.querySelector('aside').getBoundingClientRect().top -
          document.querySelector('.classesSection').getBoundingClientRect().bottom) < 1);
      assert.equal(await p.getByRole('heading', { name: 'Classes' }).count(), 1);
      assert.equal(await p.getByText('Dashboard fallback').isVisible(), mode === 'Original');
    }
    console.log('Dashboard and restricted URL match OK');
    const gpas = () => p.locator('dialog .gpa-numbers strong').allTextContents();
    const total = () => text('.gpa-total strong');
    const termValue = () => text('.term-gpa strong');
    const breakdown = () => p.locator('.gpa-total').click();
    const changeGpa = (field, value) => p.locator('#gpa-' + field).selectOption(value);
    assert.equal(await total(), '2.00');
    assert.equal(await termValue(), '2.33');
    const numberBox = await p.locator('.term-gpa strong').boundingBox();
    const labelBox = await p.locator('.term-gpa span').boundingBox();
    assert.ok(numberBox.y + numberBox.height <= labelBox.y + 1);
    assert.ok(Math.abs(numberBox.x + numberBox.width / 2 - labelBox.x - labelBox.width / 2) < 1);
    assert.equal(transcripts(), 1);
    assert.equal(await p.locator('main .gpa-numbers').count(), 0);
    const beforeGpa = requests.length;
    await click('Term GPA');
    assert.deepEqual(await gpas(), ['2.33', '2.33']); // A, B+ and F. Percentages alone are skipped.
    assert.match(await text('.gpa-tip'), /Art.*1\.33/);
    assert.equal(await p.locator('#gpa-school').inputValue(), '');
    assert.equal(await p.locator('#gpa-school option').count(), 10);
    await changeGpa('level-0', 'Honors');
    assert.deepEqual(await gpas(), ['2.33', '2.33']);
    await changeGpa('credit-0', 'Approved');
    await changeGpa('level-5', 'AP');
    await changeGpa('credit-5', 'Approved');
    assert.deepEqual(await gpas(), ['2.33', '2.67']); // F earns no bonus.
    assert.deepEqual(await p.locator('#gpa-mark-2 option').allTextContents(), ['A', 'B', 'C', 'D', 'F']);
    assert.equal(await p.locator('#gpa-mark-2').inputValue(), 'B'); // B+ in Aeries.
    await changeGpa('mark-2', 'A');
    await changeGpa('mark-2', 'B');
    assert.equal(await p.getByRole('button', { name: 'Reset grades' }).count(), 0);
    await changeGpa('mark-1', 'A');
    await changeGpa('mark-1', '');
    assert.deepEqual(await gpas(), ['2.33', '2.67']);
    await changeGpa('mark-5', 'C');
    assert.deepEqual(await gpas(), ['3.00', '3.67']);
    assert.equal(await termValue(), '2.33'); // Trial grades stay in the calculator.
    await changeGpa('mark-5', 'A');
    assert.doesNotMatch(await text('dialog'), /counts as|reset on close|official GPA|Approved adds/);
    assert.match(await text('.gpa-tip'), /History/);
    await changeGpa('credit-2', 'Exclude');
    assert.deepEqual(await gpas(), ['3.67', '5.00']);
    await click('Reset grades');
    assert.deepEqual(await gpas(), ['2.33', '2.50']);
    await changeGpa('mark-5', 'B');
    await p.keyboard.press('Escape');
    await p.locator('dialog').waitFor({ state: 'hidden' });
    assert.equal(await total(), '2.00');
    assert.equal(await text('.course:last-child .mark'), 'F');
    await breakdown();
    await p.locator('#cumulative table').waitFor();
    assert.equal(requests.length, beforeGpa);
    assert.deepEqual(await gpas(), ['2.00']);
    assert.doesNotMatch(await text('#cumulative'), /credit|based on your transcript/i);
    assert.deepEqual(await p.locator('#cumulative tbody td').allInnerTexts(),
      ['Grade 9\n2024–25 · Term 1', '3.33', 'Grade 10\n2025–26 · Fall', '0.00']);
    await p.keyboard.press('Escape');
    await p.locator('#cumulative').waitFor({ state: 'hidden' });
    assert.equal(await total(), '2.00');
    await click('View all grades');
    await click('Term GPA');
    assert.equal(await p.locator('#gpa-mark-5').inputValue(), 'F');
    assert.equal(await p.locator('#gpa-level-5').inputValue(), 'AP');
    assert.equal(await p.locator('#gpa-credit-0').inputValue(), 'Approved');
    assert.deepEqual(await gpas(), ['2.33', '2.50']);
    await click('Close');
    console.log('Local GPA choices, plain letter grades, scenario reset and no network calls OK');
    const serveTranscript = body => p.route(base + 'Transcripts.aspx', route =>
      route.fulfill({ contentType: 'text/html', body }), { times: 1 });
    for (const body of [transcript().replace('Sample student', 'Another student'), transcript().replace(student, ''), main('Sign in'),
      transcript().replace('>Gr<', '>Unknown<'), transcript().replace('>2.5<', '>unknown<'),
      transcript().replace('<td><span>B+</span></td>', '')]) {
      await serveTranscript(body);
      await p.reload();
      await p.getByRole('button', { name: 'Try again' }).waitFor();
      assert.equal(await p.locator('.gpa-total').count(), 0);
    }
    await serveTranscript(transcript().replaceAll('>09<', '>07<').replaceAll('>10<', '>08<'));
    await p.reload();
    await p.getByText(/No high school grades/).waitFor();
    assert.equal(await p.locator('.gpa-total').count(), 0);
    await serveTranscript(transcript().replaceAll('>09<', '>08<'));
    await p.reload();
    assert.equal(await total(), '0.00'); // A counted F is different from no GPA yet.
    await p.route(base + 'Transcripts.aspx', route => route.abort(), { times: 1 });
    await p.reload();
    await click('Try again');
    assert.equal(await total(), '2.00');
    // Term estimates and edits work even while a slow transcript is still loading.
    const delayed = Promise.withResolvers();
    await p.route(base + 'Transcripts.aspx', delayed.resolve, { times: 1 });
    await p.reload();
    await p.getByText('Reading transcript…').waitFor();
    await click('Term GPA');
    await changeGpa('mark-5', 'B');
    await (await delayed.promise).fulfill({ contentType: 'text/html', body: transcript() });
    assert.equal(await total(), '2.00');
    assert.equal(await p.locator('#gpa-mark-5').inputValue(), 'B');
    await click('Close');
    // A response for a previous student cannot replace the active student's result.
    const previous = Promise.withResolvers();
    await p.route(base + 'Transcripts.aspx', previous.resolve, { times: 1 });
    await p.reload();
    await p.getByText('Reading transcript…').waitFor();
    await p.evaluate(() => { document.querySelector('.StudentName').textContent = 'New student'; });
    await p.getByRole('button', { name: 'Try again' }).waitFor();
    await (await previous.promise).fulfill({ contentType: 'text/html', body: transcript() });
    assert.equal(await p.locator('.gpa-total').count(), 0);
    console.log('High school transcript GPA, term breakdown, empty records and student checks OK');
    // Four sophomore bonuses and three in junior fall leave only one for junior spring.
    const capStudent = '<span class="StudentName">Bonus student</span>';
    const capPage = summary(false).replace(student, capStudent +
      '<span>American High School - Grade 11</span><span class="SchoolYear">2026–27</span>')
      .replaceAll('>Fall<', '>Spring<').replace('English 1-A', 'AP Wld Hist').replace('History', 'AP Chemistry');
    const capUrl = base + 'GradebookSummary.aspx?cap';
    await p.route(capUrl, route => route.fulfill({ contentType: 'text/html', body: capPage }));
    const held = Promise.withResolvers();
    await p.route(base + 'Transcripts.aspx', held.resolve, { times: 1 });
    await p.goto(capUrl);
    await click('Term GPA');
    await changeGpa('mark-2', 'A');
    assert.deepEqual(await gpas(), ['2.67', '3.33']);
    const posted = (year, term, grade, names) => names.map(name =>
      `<tr id="x_ReadRow_${grade}_${term}_${name}"><td>${year}</td><td>${term}</td><td>${grade}</td>
        <td>${name}</td><td>A</td><td>5</td><td></td></tr>`).join('');
    const prior = ['AP Wld Hist', 'Honors Chemistry'];
    const history = main(`<div id="x_subHIS_Histories_UpdatePanel"><table>
      <tr id="x_trHeader"><th>Year</th><th>Tm</th><th>Gr</th><th>Course Title</th><th>Mark</th><th>Atmp</th><th>RT</th></tr>
      ${posted('2025–26', 1, 10, prior)}${posted('2025–26', 2, 10, prior)}
      ${posted('2026–27', 1, 11, ['APUSH', 'AP Lang', 'AP Chemistry'])}
      ${posted('2026–27', 2, 11, ['AP Chemistry'])}</table></div>`).replace(student, capStudent);
    await (await held.promise).fulfill({ contentType: 'text/html', body: history });
    assert.equal(await total(), '4.00');
    assert.equal(await p.locator('#gpa-mark-2').inputValue(), 'A');
    assert.deepEqual(await gpas(), ['2.67', '3.00']);
    await click('Reset grades');
    assert.deepEqual(await gpas(), ['2.33', '2.67']);
    await click('Close');
    console.log('UC honors cap across school years, including a late transcript and what-if reset OK');
    // The same abbreviation can have different UC credit across schools.
    const sampleCourses = summary(false).replace(student,
      '<span class="StudentName">Catalog student</span><span>American High School - Grade 10</span><span class="SchoolYear">2026–27</span>')
      .replace('English 1-A', 'Alg2PreCalc-Acc').replace('Math', 'E10H 26-27')
      .replace('History', 'AP Wld Hist').replace('Physics', 'Comp Intg Manf')
      .replace('>Test</div>', '>Section 4</div><span class="CourseNumber">31181</span>').replace('>Art<', '>PE 10<');
    const catalogUrl = base + 'GradebookSummary.aspx?catalog';
    let catalogPage = sampleCourses.replace('American High School - Grade 10', '');
    await p.route(catalogUrl, route => route.fulfill({ contentType: 'text/html', body: catalogPage }));
    await p.goto(catalogUrl);
    await click('Term GPA');
    const value = name => p.locator('#gpa-' + name).inputValue();
    await changeGpa('school', 'AHS');
    assert.equal(await value('level-0'), 'Accelerated');
    assert.equal(await value('credit-1'), 'Standard');
    assert.equal(await value('level-1'), 'Honors');
    assert.equal(await value('credit-2'), 'Approved');
    assert.equal(await value('credit-4'), 'Approved');
    assert.equal(await value('credit-5'), 'Exclude');
    assert.equal(await value('credit-3'), 'Review');
    await changeGpa('credit-3', 'Standard');
    assert.equal(await value('credit-3'), 'Standard');
    assert.deepEqual(await gpas(), ['2.33', '4.50']);
    const reads = requests.length;
    await changeGpa('credit-0', 'Standard');
    await changeGpa('school', 'IHS');
    assert.deepEqual(await gpas(), ['2.33', '4.50']);
    await changeGpa('school', 'KHS');
    assert.equal(await value('credit-0'), 'Review');
    assert.deepEqual(await gpas(), ['2.33', '4.00']);
    await changeGpa('school', 'IHS');
    assert.equal(requests.length, reads);
    await p.reload();
    await click('Term GPA');
    assert.equal(await value('school'), 'IHS');
    await changeGpa('school', 'AHS');
    assert.equal(await value('credit-0'), 'Standard');
    assert.equal(await value('credit-3'), 'Standard');
    await click('Use default for Alg2PreCalc-Acc');
    assert.equal(await value('credit-0'), 'Approved');
    assert.deepEqual(await gpas(), ['2.33', '4.50']);
    await changeGpa('school', 'MSJHS');
    catalogPage = sampleCourses.replace('American High School - Grade 10', '<b>American High School</b><span> - Grade 10</span>');
    await p.reload();
    await click('Term GPA');
    assert.equal(await p.locator('#gpa-school').count(), 0);
    assert.match(await text('.gpa-school'), /American High School/);
    assert.equal(await p.locator('.gpa-school a').count(), 2);
    assert.match(await p.getByRole('link', { name: 'FUSD grade scale' }).getAttribute('href'), /fremontunified[.]org/);
    assert.equal(await text('#gpa-panel > small'), 'Pluses and minuses don’t affect your GPA at FUSD.');
    const defaults = p.locator('[data-action^="gpa-auto:"]');
    await click('Use default for Comp Intg Manf');
    assert.equal(await defaults.count(), 0);
    for (const [field, changed, original] of [
      ['level-1', 'Regular', 'Honors'], ['credit-2', 'Standard', 'Approved'],
      ['level-2', 'Regular', 'AP'], ['level-0', 'Regular', 'Accelerated'],
    ]) {
      await changeGpa(field, changed);
      assert.equal(await defaults.count(), 1);
      await changeGpa(field, original);
      assert.equal(await defaults.count(), 0);
    }
    assert.deepEqual(await gpas(), ['2.33', '4.50']);
    await p.reload();
    await click('Term GPA');
    assert.equal(await defaults.count(), 0);
    await changeGpa('credit-0', 'Standard');
    await p.evaluate(() => { document.querySelector('.StudentName').textContent = 'New catalog student'; });
    await p.locator('dialog').waitFor({ state: 'hidden' });
    await click('Term GPA');
    assert.match(await text('.gpa-school'), /American High School/);
    assert.equal(await defaults.count(), 0);
    // A dashboard without a school label can still use its signed-in summary.
    await p.route(base + 'GradebookSummary.aspx', route => route.fulfill({
      contentType: 'text/html',
      body: sampleCourses.replace('Catalog student', 'Sample student'),
    }), { times: 1 });
    await goto('Dashboard');
    await click('Term GPA');
    assert.match(await text('.gpa-school'), /American High School/);
    assert.equal(await defaults.count(), 0);
    assert.deepEqual(await gpas(), ['2.33', '4.50']);
    assert.match(await p.locator('.gpa-school a').first().getAttribute('href'), /366;academicYearId=30$/);
    console.log('School detection, code lookup, school-specific credit, saved overrides and local reset OK');
    await goto('Dashboard');
    await p.locator('.course').first().waitFor();
    const names = () => p.locator('.course .stretch').allTextContents();
    const initial = await names();
    assert.equal(await p.locator('.course[title], .course[draggable]').count(), 0);
    const first = await courseRow(0).boundingBox();
    await p.mouse.move(first.x + 30, first.y + first.height / 2);
    await p.mouse.down();
    await p.mouse.move(first.x + 30, first.y + first.height * 1.5);
    assert.equal(await p.locator('.course.dragging').count(), 1);
    await p.keyboard.press('Escape');
    await p.mouse.up();
    assert.deepEqual(await names(), initial);
    assert.equal(await p.locator('.course.dragging, .course.after, .course.before').count(), 0);
    await courseRow(0).locator('.stretch').dragTo(courseRow(2));
    assert.deepEqual(await names(), ['Math', 'History', initial[0], ...initial.slice(3)]);
    assert.equal(await accent(courseRow(2)), '#894dce');
    await p.reload();
    await courseRow(0).waitFor();
    assert.equal(await text('.stretch'), 'Math');
    await click('View all grades');
    await courseRow(0).waitFor();
    assert.equal(await text('.stretch'), 'Math');
    const home = await browser.newPage();
    await home.goto(base + 'Dashboard.aspx');
    const topClass = home.locator('.course .stretch').first();
    assert.equal(await topClass.innerText(), 'Math');
    await courseRow(2).dragTo(courseRow(0));
    assert.deepEqual(await names(), initial);
    await topClass.filter({ hasText: initial[0] }).waitFor({ timeout: 3000 });
    await home.close();
    await courseRow(0).locator('.stretch').press('Alt+ArrowDown');
    assert.equal(await text('.stretch'), 'Math');
    await click('Settings');
    await click('Reset class order');
    assert.deepEqual(await names(), initial);
    await goto('Dashboard');
    await courseRow(0).waitFor();
    assert.deepEqual(await names(), initial);
    await p.route('**/GradebookSummary.aspx?terms', route => route.fulfill({
      contentType: 'text/html',
      body: summary(false).replace('Fall</td><td>P2', 'Spring</td><td>P2'),
    }), { times: 2 });
    await p.goto(base + 'GradebookSummary.aspx?terms');
    assert.equal(await total(), '2.00');
    assert.equal(await termValue(), '2.33');
    const loaded = transcripts();
    await breakdown();
    assert.deepEqual(await gpas(), ['2.00']);
    await click('Close');
    await click('Term GPA');
    assert.equal(await p.locator('#gpa-term').inputValue(), 'Fall');
    await changeGpa('term', 'Spring');
    assert.deepEqual(await gpas(), ['—', '—']);
    await click('Close');
    assert.equal(await p.locator('#term').inputValue(), '*');
    await p.locator('#term').selectOption('Spring');
    assert.equal(await termValue(), '—');
    await click('Term GPA');
    assert.equal(await p.locator('#gpa-term').inputValue(), 'Spring');
    await click('Close');
    await p.locator('#term').selectOption('Fall');
    assert.equal(await termValue(), '2.33');
    await click('Term GPA');
    assert.deepEqual(await gpas(), ['2.33', '2.50']);
    await click('Close');
    assert.equal(await total(), '2.00');
    assert.equal(transcripts(), loaded);
    await courseRow(0).dragTo(courseRow(1));
    await p.locator('#term').selectOption('*');
    assert.deepEqual(await names(), ['History', 'Math', initial[0], ...initial.slice(3)]);
    await p.reload();
    assert.equal(await text('.stretch'), 'History');
    await p.evaluate(() => { document.querySelector('.StudentName').textContent = 'Another student'; });
    await p.locator('.stretch').first().filter({ hasText: initial[0] }).waitFor();
    await p.locator('#term').selectOption('Fall');
    await click('Term GPA');
    assert.deepEqual(await gpas(), ['2.33', '2.33']);
    await click('Close');
    await p.locator('#term').selectOption('*');
    assert.deepEqual(await names(), initial);
    await goto('Dashboard');
    await click('Settings');
    await click('Reset class order');
    console.log('Drag, keyboard, term and student isolation, matching colors and reset OK');
    await click('View all grades');
    await p.locator('.course').first().waitFor();
    const grades = await p.locator('.course').allInnerTexts();
    assert.equal(await accent(courseRow(0)), '#894dce');
    await checkWidth();
    assert.match(grades[1], /85%/);
    assert.match(grades[2], /B\+/);
    assert.match(grades[3], /0%/);
    assert.match(grades[4], /Grade not shown/);
    assert.match(grades[5], /-2\.5%/);
    await click('Original');
    assert.ok(await p.locator('.CardWithPeriod').first().isVisible());
    await checkWidth();
    const beforeOriginal = transcripts();
    await p.reload();
    await p.getByRole('button', { name: 'Enhanced' }).waitFor();
    assert.ok(await p.locator('.CardWithPeriod').first().isVisible());
    assert.equal(transcripts(), beforeOriginal);
    await click('Enhanced');
    assert.equal(await total(), '2.00');
    assert.equal(transcripts(), beforeOriginal + 1);
    console.log('Partial grades, actual zero, blank, switching and preferences OK');
    blank = true;
    await p.reload();
    await p.getByRole('button', { name: 'Retry' }).waitFor();
    assert.equal(await total(), '2.00');
    await click('Term GPA');
    assert.deepEqual(await gpas(), ['—', '—']);
    await click('Close');
    assert.equal(await p.locator('.course').count(), 6);
    assert.equal(await p.locator('.notice').count(), 1);
    assert.doesNotMatch(await text('.glass'), /0%/);
    blank = false;
    await click('Retry');
    await p.getByText('85%', { exact: true }).waitFor();
    await p.locator('.gpa-total').waitFor();
    const beforeDetail = transcripts();
    const classTranscript = Promise.withResolvers();
    await p.route(base + 'Transcripts.aspx', classTranscript.resolve, { times: 1 });
    await click('English 1-A');
    await p.locator('.big').first().waitFor();
    await click('Edit');
    const score = p.locator('input[id^="score:"]').first();
    await score.fill('83');
    await (await classTranscript.promise).fallback();
    assert.equal(await total(), '2.29');
    assert.match(await text('.gpa-total'), /2\.00 →\s*2\.29/);
    assert.equal(await score.inputValue(), '83');
    assert.ok(await score.evaluate(input => input.matches(':focus')));
    await breakdown();
    assert.deepEqual(await gpas(), ['2.00', '2.29']);
    assert.match(await text('#cumulative'), /Projected with B/);
    await click('Close');
    assert.match(await text('.big.blue'), /83%/);
    await click('Done');
    assert.equal(await total(), '2.00');
    assert.doesNotMatch(await text('.gpa-total'), /→/);
    assert.equal(transcripts(), beforeDetail + 1);
    await checkWidth();
    assert.ok(await p.locator('[id$="_dlGN"]').isHidden());
    assert.match(await text('h1'), /English 1-A/);
    const overview = p.locator('.overview');
    assert.equal(await accent(overview), '#894dce');
    assert.match(await text('.big'), /90%/);
    assert.equal(await p.locator('.subject').count(), 0);
    assert.equal(await p.getByRole('button', { name: 'Finals', exact: true }).count(), 0);
    assert.deepEqual(await p.locator('#course option').allTextContents(), ['English 1-A · Fall 2026 · P1', 'Math · Fall 2026 · P2']);
    assert.equal(await p.locator('#course').evaluate(el => getComputedStyle(el).fontSize), '14px');
    assert.equal(await p.locator('#filter').evaluate(el => getComputedStyle(el).backgroundPositionY), '50%');
    await click('Grade history');
    assert.equal(await p.locator('.chart circle').count(), 1);
    assert.deepEqual(await p.locator('.chart text').allTextContents(), ['89%', '90%', '91%', 'Dec 15']);
    await click('Close');
    assert.match(await text('.line:not(.headings)'), /Dec 15[\s\S]*Dec 14[\s\S]*90\/100/);
    assert.equal(await p.getByText(/Scores outside visible/).count(), 0);
    assert.equal(await p.locator('.dot').count(), 0);
    assert.equal(await p.locator('.titlecell img').count(), 0);
    assert.equal(await p.locator('.notice').count(), 0);
    await click('Edit');
    assert.equal(await p.getByRole('button', { name: 'Score calculator' }).count(), 0);
    assert.equal(await text('.big.blue .mark'), 'A');
    const letterColor = selector => p.locator(selector).evaluate(el => getComputedStyle(el).color);
    const actualColor = await letterColor('.big:not(.blue) .mark');
    assert.equal(await letterColor('.big.blue .mark'), actualColor);
    const colors = new Set([actualColor]);
    for (const score of ['85', '65', '55', '75']) {
      await p.locator('input[id^="score:"]').first().fill(score);
      colors.add(await letterColor('.big.blue .mark'));
    }
    assert.equal(colors.size, 5);
    assert.equal(await letterColor('.big:not(.blue) .mark'), actualColor);
    assert.match(await text('.big.blue'), /75%/);
    assert.equal(await text('.big.blue .mark'), 'C');
    assert.equal(await total(), '2.00');
    await score.fill('0');
    assert.equal(await total(), '1.43');
    assert.equal(transcripts(), beforeDetail + 1); // Score edits reuse the transcript totals.
    await checkWidth();
    await click('Original');
    assert.ok(await p.locator('[id$="_dlGN"]').isVisible());
    assert.match(await text('.RightSide'), /90/);
    await click('Enhanced');
    await click('Reset all');
    assert.match(await text('.big.blue'), /90%/);
    assert.doesNotMatch(await text('.gpa-total'), /→/);
    await score.fill('77');
    await choose(p, 'Change class color');
    await p.locator('#customColor').fill('#285381');
    await click('Close');
    assert.equal(await accent(overview), '#285381');
    const dashboard = await browser.newPage();
    await dashboard.goto(base + 'Dashboard.aspx');
    assert.equal(await accent(dashboard.locator('.course').first()), '#285381');
    await choose(dashboard, 'Class colors');
    await dashboard.getByRole('button', { name: 'Reset to default' }).click();
    await p.waitForFunction(() => getComputedStyle(document.querySelector('#AeriesFullPageContent')
      .shadowRoot.querySelector('.overview')).getPropertyValue('--course').trim() === '#3169d9');
    assert.equal(await score.inputValue(), '77');
    assert.match(await text('.big.blue'), /77%/);
    await dashboard.close();
    await choose(p, 'Change class color');
    await click('Teal');
    await click('Close');
    console.log('Class colors, custom color, live reset and draft preservation OK');
    console.log('Live extension on sample school markup, original view preservation and reset OK');
    const drafts = p.locator('#drafts');
    const name = p.locator('#draft-name');
    const closed = () => p.locator('dialog').waitFor({ state: 'hidden' });
    const beforeSave = requests.length;
    assert.equal(await drafts.count(), 0);
    await score.focus();
    await p.keyboard.press('Control+s');
    assert.match(await name.inputValue(), /^Essay/);
    await name.fill('Try 77 <img>');
    await name.press('Enter');
    await closed();
    assert.equal(await drafts.innerText(), 'Drafts (1)');
    await drafts.click();
    assert.equal(await text('.draft-row b'), '77%');
    assert.equal(await p.locator('#draft-list img').count(), 0);
    await p.keyboard.press('Escape');
    assert.equal(await score.inputValue(), '77');
    await p.keyboard.press('Escape');
    assert.equal(await score.count(), 0);
    await drafts.click();
    await p.locator('.draft-row').click();
    assert.equal(await score.inputValue(), '77');
    assert.match(await text('.gpa-total'), /2\.00 →\s*2\.00/);
    for (const value of ['82', '95']) {
      await score.fill(value);
      await click('Save draft');
      await name.fill('Try ' + value);
      await click('Save');
      await closed();
    }
    await score.fill('88');
    await click('Save draft');
    assert.equal(await p.locator('#draft-slot').inputValue(), '');
    await click('Replace');
    assert.ok(await name.isVisible(), 'A full list requires an explicit choice');
    await p.locator('#draft-slot').selectOption('1');
    await name.fill('Try 88');
    await click('Replace');
    await closed();
    assert.equal(await drafts.innerText(), 'Drafts (3)');
    await drafts.click();
    await click('Manage Try 88');
    await name.fill('Practice');
    await click('Rename');
    await closed();
    await drafts.click();
    await click('Manage Practice');
    await click('Delete');
    await click('Cancel');
    await drafts.click();
    await click('Manage Practice');
    await click('Delete');
    await click('Delete');
    await closed();
    assert.equal(await drafts.innerText(), 'Drafts (2)');
    await drafts.click();
    await p.locator('.draft-row').first().click();
    assert.match(await text('dialog'), /unsaved edits/);
    await click('Cancel');
    assert.equal(await score.inputValue(), '88');
    assert.equal(requests.length, beforeSave);
    changed = true;
    await p.reload();
    await p.locator('.dot').first().waitFor();
    assert.equal(await accent(overview), '#138b90');
    assert.match(await text('.metrics'), /\+5%/);
    await drafts.click();
    assert.equal(await text('.draft-row b'), 'Review');
    await p.locator('.draft-row').first().click();
    assert.match(await text('dialog'), /95\/100.*77\/100/);
    assert.equal(await score.count(), 0);
    await click('Load draft');
    assert.match(await text('.big.blue'), /77%/);
    assert.match(await text('.big'), /95%/);
    assert.equal(await p.locator('.line:not(.headings)').count(), 3);
    await click('Done');
    console.log('Manual drafts, limit, rename, delete, reload, latest assignments and grade conflicts OK');
    await click('Edit');
    assert.equal(await p.getByLabel('New work earned').inputValue(), '');
    await p.getByLabel('New work earned').fill('18');
    assert.equal(await p.locator('.dot').count(), 2);
    const second = await browser.newPage();
    await second.goto(p.url());
    await second.getByRole('button', { name: 'Reading log', exact: true }).waitFor();
    await click('New work');
    assert.equal(await p.locator('.dot').count(), 1);
    await second.getByRole('button', { name: 'Reading log', exact: true }).click();
    await p.reload();
    await p.locator('.big').waitFor();
    assert.equal(await p.locator('.dot').count(), 0);
    await second.close();
    await p.evaluate(() => {
      document.querySelector('.StudentName').textContent = 'Another student';
    });
    await p.getByText(/Waiting for Aeries/).waitFor();
    assert.equal(await p.locator('.metrics').count(), 0);
    await p.evaluate(() => {
      const view = document.querySelector('[id$="_assignmentsView"]');
      view.outerHTML = view.outerHTML;
    });
    await p.locator('.metrics').waitFor();
    assert.equal(await accent(overview), '#3169d9');
    assert.doesNotMatch(await text('.metrics'), /\+5%/);
    assert.equal(await drafts.count(), 0);
    await p.getByRole('button', { name: 'Retry cumulative GPA' }).waitFor();
    assert.equal(await p.locator('.gpa-total').count(), 0);
    console.log('New assignments, grade changes, read state and student isolation OK');
    await p.evaluate(() => {
      const menu = document.querySelector('[id$="_dlGN"]');
      menu.addEventListener('change', () => {
        setTimeout(() => {
          const view = document.querySelector('[id$="_assignmentsView"]');
          view.outerHTML = view.outerHTML.replaceAll('95', '85').replace('Essay &lt;', 'Trigonometry &lt;');
        }, 150);
      });
    });
    await p.getByLabel('Switch class').selectOption('1');
    await p.getByRole('heading', { name: /Math/ }).first().waitFor();
    assert.match(await text('.big'), /85%/);
    assert.match(await text('.details'), /Period 2/);
    assert.equal(await p.locator('.dot').count(), 0);
    assert.match(p.url(), /class=Math/);
    await click('Original');
    assert.equal(await p.locator('[id$="_dlGN"]').inputValue(), '2');
    await click('Enhanced');
    await click('Settings');
    assert.doesNotMatch(await text('dialog'), /goal/i);
    await p.locator('#colors summary').click();
    await p.getByLabel('Appearance').selectOption('dark');
    assert.equal(await p.locator('.ae.dark').count(), 1);
    assert.ok(await p.locator('.swatches').isVisible());
    await p.getByLabel('Color scheme').selectOption('custom');
    await p.locator('#accent').fill('#aabbcc');
    assert.equal(await accent(overview), '#aabbcc');
    await click('Gold');
    assert.equal(await p.locator('#scheme').inputValue(), 'class');
    await p.getByLabel('Appearance').selectOption('light');
    assert.doesNotMatch(await text('dialog'), /Remember grades|No cross-device sync|Clear local|Advanced settings|Aeries Enhanced/i);
    await click('Close');
    assert.equal(await accent(overview), '#dba414');
    assert.doesNotMatch(await text('.metrics'), /goal|pts to go/i);
    const rule = 'Drop the Lowest 1 Scores in Essays According To % Score and Replace with Nothing.';
    const cards = [70, 100].map(score => `<div class="Card"><div class="TextHeading">Paper ${score}</div>
      <div class="TextSubSectionCategory">Essays</div><div class="RightSide">${score} / 100</div></div>`).join('');
    await p.route('**/GradebookDetails.aspx?rules=*', route => route.fulfill({
      contentType: 'text/html',
      body: detail().replaceAll('<td>90</td><td>100</td><td>90%</td>', '<td>190</td><td>200</td><td>95%</td>')
        .replace('<table>', `<div id="ctl00_MainContent_subGBS_gbkRules">Rule 1 - ${rule}<br>Rule 2 - ${rule}</div>${cards}<table>`)
        .replaceAll('190</td><td>200', route.request().url().endsWith('unknown') ? '285</td><td>300' : '190</td><td>200'),
    }), { times: 3 });
    await p.goto(base + 'GradebookDetails.aspx?rules=2');
    const checkAeriesView = async () => {
      assert.equal(await text('.subtotal'), '190/200');
      assert.equal(await p.locator('.flag').count(), 1);
      assert.doesNotMatch(await text('.ae'), /Written rules|Projection starts|2 rules|Rule 1 - Drop/i);
    };
    await checkAeriesView();
    await click('Edit');
    await p.getByRole('button', { name: 'Aeries', pressed: true }).waitFor();
    await click('2 rules');
    assert.match(await text('.ae'), /Rule 1 - Drop[\s\S]*Rule 2 - Drop/);
    assert.match(await text('.drop-choice'), /1 drop · 190\/200[\s\S]*2 drops · 100\/100/);
    assert.match(await text('.big'), /95%/);
    assert.match(await text('.big.blue'), /95%/);
    await click('Written rules');
    assert.match(await text('.big.blue'), /100%/);
    await p.getByLabel('Paper 70 earned').fill('105');
    assert.match(await text('.big.blue'), /105%/);
    await click('Aeries');
    assert.equal(await text('.subtotal'), '205/200');
    assert.match(await text('.big.blue'), /102.5%/);
    assert.equal(await p.locator('.flag').count(), 1);
    assert.equal(await p.getByLabel('Paper 70 earned').inputValue(), '105');
    assert.equal(await p.getByLabel('Paper 70 impact').innerText(), '+7.5%');
    await click('Written rules');
    assert.match(await text('.big.blue'), /105%/);
    assert.equal(await p.locator('.flag').count(), 2);
    await click('Aeries');
    await click('Reset all');
    assert.match(await text('.big.blue'), /95%/);
    assert.match(await text('.big'), /95%/);
    await click('Written rules');
    await click('Done');
    await checkAeriesView();
    await p.reload();
    await checkAeriesView();
    await p.locator('[data-action="score:0:0"]').click();
    await p.getByRole('button', { name: 'Written rules', pressed: true }).waitFor();
    assert.equal(await p.locator('.flag').count(), 2);
    await click('Done');
    await checkAeriesView();
    await p.goto(base + 'GradebookDetails.aspx?rules=unknown');
    assert.equal(await text('.subtotal'), '285/300');
    assert.equal(await p.locator('.flag').count(), 0);
    assert.equal(await text('button.impact'), '—');
    assert.doesNotMatch(await text('.ae'), /Written rules|2 rules/i);
    await click('Edit');
    assert.match(await text('.ae'), /No unique drop count matches/);
    assert.equal(await p.locator('.drop-choice').count(), 0);
    console.log('Aeries view, Edit-only drop choices and unknown drop counts OK');
    unsupported = true;
    await goto('GradebookDetails');
    await p.getByText(/grading method is not supported/).waitFor();
    assert.ok(await p.locator('#AeriesFullPageContent').isVisible());
    // The portal may insert the student's name and gradebook after startup.
    await p.route('**/GradebookDetails.aspx?class=Math*', route =>
      route.fulfill({ contentType: 'text/html', body: '<main></main>' }), { times: 1 });
    await p.goto(base + 'GradebookDetails.aspx?class=Math&term=Fall&period=2');
    await p.evaluate(html => {
      document.querySelector('main').innerHTML = html;
      document.querySelector('select').onchange = () => {
        const view = document.querySelector('[id$="_assignmentsView"]');
        view.outerHTML = view.outerHTML.replace('Essay &lt;', 'Algebra &lt;');
      };
    }, detail());
    await p.getByRole('heading', { name: /Math/ }).first().waitFor();
    assert.match(await text('.rowname'), /Algebra/);
    // Some pages wire the native class picker only when the load event fires.
    await p.route('**/GradebookDetails.aspx?class=Math*', route => route.fulfill({
      contentType: 'text/html', body: detail() + `<script>
        addEventListener('load', () => {
          document.querySelector('select').onchange = () => {
            const view = document.querySelector('[id$="_assignmentsView"]');
            view.outerHTML = view.outerHTML.replace('Essay &lt;', 'Geometry &lt;');
          };
        });
      </script>`
    }), { times: 1 });
    await p.reload();
    await p.getByRole('heading', { name: /Math/ }).first().waitFor();
    assert.match(await text('.rowname'), /Geometry/);
    assert.ok(requests.every(r => r.startsWith('GET ')));
    console.log('In-place switching, settings, restricted pages and unsupported gradebook fallback OK');
    // Keep categories in Aeries order as we cross both volatility cutoffs.
    const counts = [21, 20, 10, 2, 1, 0];
    const totals = counts.map(n =>
      `<tr><td>Set ${n}</td><td>${n ? 20 : 0}</td><td>${9 * n}</td><td>${10 * n}</td><td>${n ? '90%' : ''}</td></tr>`).join('');
    const work = counts.flatMap(n => Array.from({ length: n }, (_, i) =>
      `<div class="Card"><div class="TextHeading">Work ${i}</div>
       <div class="TextSubSectionCategory">Set ${n}</div><div class="RightSide">9 / 10</div></div>`)).join('');
    await p.route('**/GradebookDetails.aspx?volatility', route => route.fulfill({
      contentType: 'text/html',
      body: main(`${select}<div id="ctl00_MainContent_subGBS_assignmentsView">
        <table><tr><th>Category</th><th>Weight</th><th>Points</th><th>Max</th><th>Perc</th></tr>
        ${totals}<tr><td>Total</td><td></td><td>486</td><td>540</td><td>90%</td></tr></table>${work}
        <div class="Card"><div class="TextHeading">Excused project</div>
          <div class="TextSubSectionCategory">Set 1</div><div class="RightSide">Excused / 10</div></div></div>`),
    }), { times: 1 });
    await p.goto(base + 'GradebookDetails.aspx?volatility');
    const labelsByCategory = p.locator('.volatility');
    await labelsByCategory.first().waitFor();
    assert.deepEqual(await labelsByCategory.allInnerTexts(),
      ['Low volatility', 'Medium volatility', 'High volatility', 'High volatility', 'High volatility', 'Not enough data']);
    assert.equal(await text('.category:has(.volatility.peak) .category-title'), 'Set 1');
    await labelsByCategory.nth(2).hover();
    const tip = p.locator('[role=tooltip]:visible');
    assert.equal(await tip.innerText(), 'Fewer assignments mean each one counts more. We use the average point value of assignments in this category.');
    assert.equal(await labelsByCategory.evaluateAll(labels => new Set(labels.map(el => getComputedStyle(el).color)).size), 1);
    await p.mouse.move(2, 2);
    assert.equal(await tip.count(), 0);
    await labelsByCategory.last().focus();
    assert.match(await tip.innerText(), /No graded assignments/);
    console.log('Volatility levels, highlight, hover and keyboard focus OK');
    await p.goto(pathToFileURL(resolve(dir, 'preview.html')).href);
    const columns = () => p.locator('.headings').first().evaluate(row =>
      Array.from(row.children, cell => cell.getBoundingClientRect().x));
    const initialColumns = await columns();
    const active = () => p.locator('.ae').evaluate(el => el.getRootNode().activeElement?.id);
    const firstRow = p.locator('.line:not(.headings)').first();
    const firstScore = p.locator('[data-action="score:0:0"]');
    await firstScore.press('ArrowDown');
    assert.ok(await p.locator('[data-action="score:0:1"]').evaluate(el => el.matches(':focus')));
    await click('Edit');
    await p.keyboard.press('ArrowDown');
    assert.equal(await active(), 'score:0:0');
    await p.keyboard.type('4');
    await click('Grade history');
    await p.keyboard.press('Escape');
    await p.locator('dialog').waitFor({ state: 'hidden' });
    assert.ok(await p.locator('.big.blue').isVisible());
    await p.getByLabel('Reading portfolio earned').press('ArrowDown');
    assert.equal(await active(), 'score:1:0');
    await p.keyboard.press('ArrowUp');
    assert.equal(await active(), 'score:0:9');
    await p.keyboard.press('Escape');
    assert.equal(await p.locator('.editbar, .big.blue, .line.edited').count(), 0);
    assert.match(await text('.big'), /97\.45%/);
    assert.equal(await firstScore.innerText(), '—/');
    await click('+ Assignment');
    await p.keyboard.type('35');
    await p.keyboard.press('Escape');
    assert.equal(await p.locator('.line:not(.headings)').count(), 14);
    console.log('Escape restores actual grades and arrows cross assignment categories OK');
    await firstRow.locator('.due').click();
    assert.equal(await active(), 'score:0:0');
    await p.keyboard.type('13');
    await firstRow.locator('.score-box > span').click();
    await p.keyboard.type('16');
    assert.equal(await firstRow.locator('.percent').innerText(), '80%');
    await click('Done');
    await firstRow.locator('.percent').click();
    assert.equal(await active(), 'percent:0:0');
    await p.keyboard.type('85%');
    const earned = firstRow.locator('input[id^="score:"]');
    assert.equal(await earned.inputValue(), '17');
    assert.equal(await firstRow.locator('.impact').innerText(), '-0.63%');
    await p.keyboard.press('ArrowRight');
    assert.equal(await active(), 'impact:0:0');
    await p.keyboard.type('+0.5%');
    assert.match(await text('.overview'), /\+0\.5% overall/);
    assert.match(await text('.big.blue'), /97\.95%/);
    await p.keyboard.press('ArrowDown');
    assert.equal(await active(), 'impact:0:1');
    await p.keyboard.press('ArrowUp');
    await p.keyboard.press('ArrowLeft');
    assert.equal(await active(), 'percent:0:0');
    await firstRow.locator('.done').click();
    assert.equal(await active(), 'score:0:0');
    await p.keyboard.type('10');
    assert.equal(await firstRow.locator('.percent').innerText(), '50%');
    await click('Sonnet analysis');
    assert.equal(await active(), 'score:0:2');
    assert.ok(await p.locator('.row-details').isVisible());
    await firstRow.locator('input[id^="max:"]').fill('0');
    await firstRow.locator('.percent').click();
    await p.keyboard.type('80');
    assert.equal(await firstRow.locator('.rate-error').innerText(), 'Enter a positive maximum score');
    assert.equal(await earned.inputValue(), '10');
    await click('Done');
    await firstRow.locator('.impact').click();
    await p.keyboard.type('-1');
    assert.match(await text('.overview'), /-1% overall/);
    await firstRow.locator('.titlecell').click({ position: { x: 2, y: 2 } });
    assert.equal(await active(), 'score:0:0');
    await click('Grade history');
    await p.mouse.click(3, 3);
    await p.locator('dialog').waitFor({ state: 'hidden' });
    assert.match(await text('.overview'), /-1% overall/);
    await click('Done');
    assert.equal(await firstRow.locator('.percent').innerText(), '—');
    await p.locator('[data-action="max:0:0"]').click();
    assert.equal(await active(), 'max:0:0');
    await p.keyboard.type('30');
    assert.equal(await p.getByLabel('Writing prompt 2 possible').inputValue(), '30');
    for (const [key, id] of [['ArrowDown', 'max:0:1'], ['ArrowLeft', 'score:0:1'],
      ['ArrowUp', 'score:0:0'], ['ArrowRight', 'max:0:0']]) {
      await p.keyboard.press(key);
      assert.equal(await active(), id);
    }
    await click('Done');
    await click('+ Assignment');
    assert.equal(await active(), 'max:0:10');
    await p.keyboard.type('50');
    await p.keyboard.press('Enter');
    assert.equal(await active(), 'score:0:10');
    await p.keyboard.type('45');
    assert.equal(await text('.line.edited .percent'), '90%');
    await p.keyboard.press('ArrowRight');
    await p.keyboard.press('Enter');
    await p.keyboard.type('40');
    assert.equal(await text('.line.edited .percent'), '80%');
    await click('Done');
    await p.locator('[data-action="weight:0"]').click();
    assert.equal(await active(), 'weight:0');
    await click('Done');
    await p.locator('[data-action="score:0:0"]').click();
    assert.equal(await active(), 'score:0:0');
    assert.deepEqual(await columns(), initialColumns);
    const scoreInput = p.getByLabel('Writing prompt 2 earned');
    const possible = p.getByLabel('Writing prompt 2 possible');
    for (const field of [possible, p.getByLabel('Classwork & Homework weight'), scoreInput]) {
      await field.focus();
      assert.ok(await field.evaluate(el => {
        const s = getComputedStyle(el);
        return parseFloat(s.outlineWidth) > 0 && parseFloat(s.outlineWidth) + parseFloat(s.outlineOffset) <= 0;
      }), 'The focus ring must stay inside the number field');
    }
    assert.equal(await scoreInput.evaluate(el => getComputedStyle(el, '::placeholder').color), 'rgba(0, 0, 0, 0)');
    const box = await scoreInput.boundingBox();
    const otherImpact = p.locator('.line:not(.headings) .impact').nth(1);
    const before = await otherImpact.innerText();
    await scoreInput.pressSequentially('18');
    assert.notEqual(await otherImpact.innerText(), before);
    assert.match(await text('.big.blue'), /97.04%/);
    assert.match(await text('.overview'), /-0\.41% overall/);
    assert.deepEqual(await scoreInput.boundingBox(), box);
    await possible.fill('');
    await scoreInput.focus();
    assert.equal(await possible.inputValue(), '20');
    assert.match(await text('.big.blue'), /97\.04%/);
    assert.ok(await p.locator('.big .mark').evaluateAll(marks => marks.length === 2 &&
      marks.every(el => getComputedStyle(el).fontSize === getComputedStyle(el.parentElement).fontSize)));
    const undo = p.getByRole('button', { name: 'Undo edit' });
    assert.match(await undo.getAttribute('title'), /Previously ungraded/);
    assert.doesNotMatch(await text('.line.edited'), /Was/);
    await click('Undo edit');
    assert.equal(await scoreInput.inputValue(), '');
    await p.getByLabel('Writing prompt 1 earned').fill('15');
    assert.match(await undo.getAttribute('title'), /Restore 20\/20/);
    await click('Undo edit');
    await scoreInput.pressSequentially('-5');
    assert.equal(await scoreInput.getAttribute('aria-invalid'), 'false');
    assert.equal(await text('.line.edited .percent'), '-25%');
    assert.equal(await text('.line.edited .impact'), '-5.54%');
    assert.equal(await p.locator('.headings .impact').first().getAttribute('title'), 'Change in course grade (%)');
    assert.match(await text('.big.blue'), /A-\s*91\.9%/);
    await scoreInput.fill('−2.5');
    await possible.fill('0');
    assert.equal(await text('.line.edited .percent'), 'Penalty');
    assert.match(await text('.big.blue'), /96\.8%/);
    await possible.fill('-1');
    assert.equal(await possible.getAttribute('aria-invalid'), 'true');
    assert.match(await text('.points .loss'), /0 to 100,000/);
    await possible.fill('20');
    await scoreInput.fill('-100001');
    assert.equal(await scoreInput.getAttribute('aria-invalid'), 'true');
    assert.equal(await text('.big.blue'), '—');
    await scoreInput.fill('0');
    assert.doesNotMatch(await text('.big.blue'), /97.45/);
    await click('Settings');
    await p.locator('#zeros').check();
    await click('Close');
    await p.locator('#filter').selectOption('missing');
    await scoreInput.selectText();
    await p.keyboard.type('15');
    assert.equal(await scoreInput.inputValue(), '15');
    await click('Undo edit');
    assert.equal(await active(), 'filter');
    await p.locator('#filter').selectOption('all');
    await scoreInput.fill('');
    assert.match(await text('.big.blue'), /97.45%/);
    assert.doesNotMatch(await text('.ae'), /Score calculator|Predict my grade|Keep my letter grade/i);
    const pinned = p.locator('.overview');
    const finalScore = p.getByLabel('Semester final earned');
    for (const width of [1366, 771, 390, 320]) {
      await p.setViewportSize({ width, height: 560 });
      await finalScore.scrollIntoViewIfNeeded();
      await finalScore.fill('0');
      assert.match(await text('.gpa-total'), /3\.67 →\s*3\.60/);
      assert.ok(await pinned.evaluate(el => el.scrollWidth <= el.clientWidth));
      await finalScore.fill('76');
      assert.equal(await total(), '3.67');
      assert.ok(await pinned.locator('.gpa-total strong').evaluate(el => {
        const rect = el.getBoundingClientRect();
        return el.getRootNode().elementFromPoint(rect.x + 2, rect.y + rect.height / 2) === el;
      }), 'Cumulative GPA stays visible while editing and scrolling');
      assert.equal(await text('.overview .mark'), 'A');
      assert.match(await text('.overview'), /97\.45%/);
      assert.ok((await p.locator('header').boundingBox()).y < 0);
      assert.match(await text('.big.blue'), /A\s*93\.16%/);
      const change = pinned.locator('.loss');
      assert.equal(await change.innerText(), '-4.29%');
      assert.ok(await change.evaluate(el => {
        const rect = el.getBoundingClientRect();
        return el.getRootNode().elementFromPoint(rect.x + 2, rect.y + rect.height / 2) === el;
      }), 'The overall change must remain visible while scrolled');
      const box = await pinned.boundingBox();
      assert.ok(Math.abs(box.y) < 1 && box.x + box.width <= width);
      assert.ok(await pinned.evaluate(el => el.scrollWidth <= el.clientWidth));
      const [actual, projected] = await pinned.locator('.big').evaluateAll(grades =>
        grades.map(el => parseFloat(getComputedStyle(el).fontSize)));
      assert.ok(actual < projected && projected >= 20);
      await finalScore.fill('');
      assert.doesNotMatch(await text('.overview'), /% overall/);
    }
    await p.setViewportSize({ width: 1366, height: 768 });
    await p.evaluate(() => window.scrollTo(0, 0));
    assert.equal(await pinned.count(), 1);
    assert.ok((await pinned.boundingBox()).y > 0);
    await click('Reset all');
    assert.match(await text('.big.blue'), /A\s*97\.45%/);
    await p.locator('.headings .score').first().click();
    await scoreInput.pressSequentially('79');
    assert.ok(await scoreInput.evaluate(el => {
      const box = el.getBoundingClientRect();
      return el.getRootNode().elementFromPoint(box.x + box.width / 2, box.y + box.height / 2) === el;
    }), 'A re-sorted score must stay clear of the sticky header');
    await click('Reset all');
    await click('+ Category');
    await p.getByLabel('Category name').fill('Projects');
    await p.getByLabel('Projects weight').fill('-5');
    assert.equal(await p.getByLabel('Projects weight').getAttribute('aria-invalid'), 'true');
    await p.getByLabel('Projects weight').fill('5');
    assert.match(await text('.notice'), /105%/);
    await p.getByLabel('Classwork & Homework weight').fill('20');
    assert.equal(await p.locator('.notice').count(), 0);
    await p.locator('.add').last().click();
    assert.equal(await active(), 'max:3:0');
    await p.getByLabel('Assignment name').fill('Draft');
    await p.getByLabel('Draft earned').fill('17');
    assert.equal(await text('.big.blue'), '—');
    assert.match(await text('.points .loss'), /maximum score/);
    await p.getByLabel('Draft possible').fill('20');
    assert.equal(await p.locator('.points .loss').count(), 0);
    assert.match(await p.locator('.category-heading').last().innerText(), /85%/);
    await p.getByLabel('Draft earned').fill('-.5');
    assert.match(await p.locator('.category-heading').last().innerText(), /-2\.5%/);
    await scoreInput.fill('--');
    await click('Remove assignment');
    await click('Remove category');
    assert.equal(await scoreInput.inputValue(), '--');
    assert.equal(await text('.big.blue'), '—');
    await click('Reset all');
    await click('Done');
    await click('2 new');
    assert.equal(await p.locator('.rowname').count(), 2);
    await click('2 new');
    await p.getByLabel('Search assignments').fill('Sonnet');
    assert.equal(await p.locator('.rowname').count(), 1);
    await p.getByLabel('Search assignments').fill('');
    await click('Grade history');
    assert.ok((await p.locator('.chart circle').count()) > 1);
    const labels = await p.locator('.chart text').allTextContents();
    assert.ok(labels.filter(label => label.endsWith('%')).length >= 2);
    assert.equal(labels.filter(label => /^[A-Z][a-z]{2} \d+$/.test(label)).length, 4);
    await p.locator('.chart circle').first().focus();
    assert.equal(await p.locator('#point0.highlight').count(), 1);
    const chart = await p.locator('.chart').boundingBox();
    const dots = p.locator('.chart circle');
    for (const height of [0.1, 0.78]) {
      for (let i = 0; i < await dots.count(); i++) {
        const box = await dots.nth(i).boundingBox();
        await p.mouse.move(box.x + box.width / 2, chart.y + chart.height * height);
        assert.equal(await p.locator('.history-list .highlight').getAttribute('id'), 'point' + i);
      }
    }
    await p.locator('.chart').click();
    assert.ok(await p.locator('dialog').isVisible());
    await p.keyboard.press('Escape');
    await p.locator('dialog').waitFor({ state: 'hidden' });
    await click('Grade history');
    await click('Close');
    assert.doesNotMatch(await text('.ae'), /goal|pts to go|Score calculator/i);
    console.log('Inline editing, categories, scores, filters and chart OK');
    for (const width of [1440, 1024, 820, 600, 390, 320]) {
      await p.setViewportSize({ width, height: 800 });
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'width ' + width);
    }
    await p.setViewportSize({ width: 1366, height: 768 });
    await click('All classes');
    assert.doesNotMatch(await text('.ae'), /goal|pts to go/i);
    await click('View all grades');
    assert.match(await text('.ae h2'), /Gradebook/);
    assert.equal(await total(), '3.67');
    const offline = requests.length;
    await breakdown();
    assert.deepEqual(await gpas(), ['3.67']);
    assert.equal(requests.length, offline);
    for (const width of [1366, 768, 390, 320]) {
      await p.setViewportSize({ width, height: 768 });
      assert.ok(await p.locator('dialog').evaluate(n => n.scrollWidth <= n.clientWidth + 1));
    }
    await click('Close');
    await click('Term GPA');
    assert.deepEqual(await gpas(), ['3.80', '4.00']);
    assert.equal(await p.locator('#gpa-mark-1').inputValue(), 'A'); // A- in Aeries.
    assert.equal(await p.locator('#gpa-level-1').inputValue(), 'AP');
    assert.equal(await p.locator('#gpa-level-3').inputValue(), 'Honors');
    for (const width of [1366, 768, 390, 320]) {
      await p.setViewportSize({ width, height: 768 });
      assert.ok(await p.locator('dialog, .gpa-row, .gpa-strip, .gpa-school').evaluateAll(nodes =>
        nodes.every(n => n.scrollWidth <= n.clientWidth + 1)));
    }
    await p.setViewportSize({ width: 1366, height: 768 });
    await click('Close');
    await click('AP World History');
    await click('Edit');
    await click('1 rule');
    assert.match(await text('.info'), /Drop the Lowest/);
    assert.match(await text('.flag'), /Dropped/);
    await click('All classes');
    await click('Chemistry Lab');
    await p.getByLabel('Filter assignments').selectOption('missing');
    assert.equal(await p.locator('.rowname').count(), 1);
    assert.match(await text('.flag'), /Missing/);
    await click('Settings');
    assert.equal(await p.locator('dialog input[type=checkbox]').count(), 1);
    assert.ok(await p.locator('#zeros').isVisible());
    await click('Close');
    console.log('Rule labels, missing work and compact settings OK');
    assert.deepEqual(errors, []);
    console.log('Responsive widths and browser errors OK');
  } finally {
    await browser.close();
  }
})();
