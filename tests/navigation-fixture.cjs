// Disposable Chromium with intercepted, synthetic portal pages only.
const { chromium } = require('playwright');
const { resolve } = require('node:path');
const { descriptions } = require('../navigation.js');

const dir = resolve(__dirname, '..');
const base = 'https://fremontusd.aeries.net/student/';
const title = text => text.replace(/\b\w/g, ch => ch.toUpperCase());
const labels = [...descriptions.keys()].filter(name => name !== 'service learning').map(title);
const links = labels.map((label, i) =>
  `<a href="Example${i}.aspx?active=1#menu">${label}</a>`).join('');
const html = `<!doctype html><meta charset="utf-8">
<style>
body { margin:0; background:#eef1f4; font:14px system-ui; }
nav { float:left; width:170px; background:#223554; }
nav a { display:block; color:white; text-decoration:none; padding:6px; }
main { margin-left:180px; }
@media(max-width:800px){nav { float:none; position:absolute; top:900px; } main { margin:0; }}
</style>
<div class="StudentName">Demo Student</div>
<nav>${links}
<a href="Example0.aspx?active=1#menu">Service Hours</a>
<a href="Directory.aspx">Office Telephone</a>
<a href="Custom.aspx">Local &lt;em&gt;pages&lt;/em&gt;</a>
<a href="javascript:void(0)">Excluded script</a>
<a href="https://invalid.example/student/Hidden.aspx">Excluded site</a>
<a href="Logout.aspx">Excluded signout</a>
<a href="Invisible.aspx" hidden style="display:none">Excluded hidden</a>
<a href="Download.aspx" download>Excluded download</a>
<div aria-disabled="true"><a href="Blocked.aspx">Excluded disabled</a></div>
<div aria-hidden="true"><a href="Hidden.aspx">Excluded parent</a></div>
</nav>
<main><a href="Other.aspx">Excluded outside</a>
<div id="AeriesFullPageContent" class="classesSection">
<div class="CardWithPeriod"><span class="TextHeading">Sample course</span><span class="RightSide">A</span></div>
</div></main>
<script>
window.opened = [];
window.portalKeys = [];
document.addEventListener('keydown', e => portalKeys.push(e.key));
document.querySelector('nav').onclick = e => {e.preventDefault(); opened.push(e.target.getAttribute('href'));};
</script>`;

async function launch(path = dir) {
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium', headless: true,
    args: ['--disable-extensions-except=' + path, '--load-extension=' + path],
    viewport: { width: 1366, height: 768 },
  });
  const requests = [], errors = [];
  await context.route(/^https?:/, route => {
    requests.push(route.request().url());
    return route.fulfill({ contentType: 'text/html', body: html });
  });
  const page = context.pages()[0];
  page.setDefaultTimeout(3500);
  page.on('pageerror', e => errors.push(e.message));
  return { context, page, requests, errors };
}

module.exports = { dir, base, launch };
