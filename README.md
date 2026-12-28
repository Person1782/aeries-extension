# Aeries Enhanced

A Chrome extension for Fremont Unified's student gradebook. It runs directly on the dashboard, Gradebook Summary and Gradebook Details pages at `https://fremontusd.aeries.net/student/`. The on-page **Original** switch brings back the school's controls. Edits stay in the current tab.

## Try it with sample grades

Open `preview.html` in a browser. Click the dash in the **Writing prompt 2** score and type **18**. The sample projection changes from 97.45% to 97.04%. Click **Reset all** to undo it. **All classes** opens the sample dashboard. The sidebar and Original view are illustrative. The preview works offline and resets on reload.

## Load it in Chrome

1. If you downloaded a ZIP, unpack it into a folder you will keep. If you already have this project open in VS Code, use the project folder directly.
2. Visit `chrome://extensions`. Turn off Aeries Grades+ while using Aeries Enhanced. Both extensions change the same parts of the page.
3. Turn on **Developer mode**, select **Load unpacked** and choose the folder containing `manifest.json`.
4. Reload the Fremont student dashboard or gradebook. You can switch between **Original** and **Enhanced** on the page. To pick up code edits, click **Reload** on the extension card and refresh the Aeries tab.

No build step, account setup or package installation is needed to run the extension. If a managed device has disabled **Load unpacked**, the standalone sample preview still works.

## Search pages

In **Enhanced**, type a page name in **Search pages** beside the settings menu. Try `servce hours`, `volunteer hours`, `community service` or `volunter hours` if your school shows Service Hours. Some schools call it [Service Learning](https://support.aeries.com/support/solutions/articles/14000081777). Arrow keys select a result, Enter opens the selection or first match, and Escape closes the list. You can also click a result. Aeries’ own search still handles student and class lookups. **Search assignments** still filters work inside one class.

The search uses the current visible portal menu. If a school hides links inside a section, expand it first. For example, open **Grades** and try `transcrpts` for **Transcripts** or `university application` for **College Entrance Requirements**. Every eligible link supports name and typo matching. Meaning-based search covers the [recognized page names](navigation.js). Hidden, disabled, unsupported and missing links are skipped. A section result opens its submenu. When the submenu contains a page of the same name, that page takes priority. A menu or student change invalidates old results. **Original** and the offline preview have no added search field.

Search runs locally with a [bundled model](model/README.md) and no extra permissions or setup. The extension never crawls pages or saves queries. Spelling matches appear immediately, including when the model is unavailable. Meaning-based matches can follow after a short pause. Use page terms only. The worker receives the typed search words and recognized page names. It does not receive page URLs, student profiles, grade data or assignment records.

## Using the gradebook

- Choose a term on the class list. Click a class name to open it, or choose its missing or new count to filter the assignments. The class title opens the Aeries course selector.
- The class picker, term and grade stay visible as you scroll. **Edit** shows the projected letter and percentage beside the actual grade. Scroll to the top for settings and the **Original** switch.
- The actual letter comes from Aeries. For changes, the projected letter uses the displayed percentage and estimates A at 93%, A− at 90%, B+ at 87%, B at 83%, and the same pattern through D− at 60%. Your teacher’s cutoffs may differ.
- Open an assignment name to see its dates, description and teacher notes when present. This also clears its blue new-work dot. Column headings sort within categories. In **Grade history**, move left or right anywhere across the chart or tab through the dots to see assignments by due date. Click outside or press Escape to close it.
- **Impact** shows how much the assignment changes your course grade. For example, going from 91% to 92% displays as **+1%**. For a simulated change, it compares the scenario to the same scenario with just that edit reversed. A drop rule can move to another row.
- Click a date or empty space in a row to select the earned score. Click a specific value to edit the maximum, **Percent**, **Impact** or category weight. **+ Assignment** starts in the maximum score field. Press **Enter** there to select the earned score. Use **← / →** to move across the numeric fields and **↑ / ↓** to move through visible rows in the same column.
- Entering **85%** on an assignment worth 20 sets the score to **17/20**. Entering **+0.5%** under **Impact** finds a score that raises the course grade by that amount, keeping other edits fixed. The calculation uses unrounded scores. Some targets require extra credit or negative scores, and some are impossible under the grading rules.
- **Edit** also opens the controls for adding a category. A blank restores the recorded value. A typed zero counts. The change under the projection compares all edits with your starting grade. Choose **Done** to discard the scenario. Switching classes, reloading or refreshing tracking settings also discards temporary edits.
- Earned points can be negative. For a penalty that removes two points without adding to the total possible, enter **-2 / 0** in a category with graded work. Possible points and category weights must be zero or higher.
- Open **••• → Class colors** on the dashboard or **••• → Change class color** in a course. Choose a swatch, use **Custom color**, or select **Reset to default**. A class color carries through to the pinned header, categories and history graph. The grade and impact colors stay independent.
- **Color scheme** starts on **By class**. Choose **Classic** to remove subject tints, **Cobalt** or **Navy** for a shared palette, or **Custom** for one accent across classes. Choosing a class color switches back to **By class**. The three-dot menu also has appearance, zero highlighting, local tracking and **Advanced settings** for test-file tools.

The defaults use subject names and abbreviations. Math starts red, English blue, science green, history orange and world languages purple. These are starting choices informed by [The JAMS Journal](https://resources.finalsite.net/images/v1759248179/smmusdorg/tm5r25xodthhzametuvo/jamsjournal0625.pdf#page=10), [The Johnsonian](https://mytjnow.com/2020/09/16/what-color-is-english/) and [The Prowler](https://qohsjournalism.wordpress.com/what-color-is-each-subject-according-to-qo/). Individual schools disagree. Engineering starts teal, arts pink, PE gold and unrecognized courses indigo.

## Confidence and privacy

The dashboard can read the signed-in Aeries summary. Class selection uses the portal's own menu. Simulated scores are never sent to Aeries. There is no analytics service, remote database, background polling or password collection.

Local tracking starts on the first readable class visit. Reopening the class compares its assignments and marks to the last observation. The dashboard reflects the most recent class check. Each browser profile has separate history. There is no sync across Chromebooks. Class colors are local preferences keyed by student, class, term and period. They work with tracking off and survive clearing grade data. Missing student or class details, duplicate assignment identifiers or an incomplete list can suspend comparisons.

Chrome local extension storage holds preferences, hashed identifiers, the latest scores, changes and unread markers. Treat this as private data. On a shared profile, choose **Settings → Clear local grade data** to erase snapshots and disable tracking. Turning off tracking alone preserves existing records. Developer exports omit student and teacher identities, assignment names and comments. They still contain grades, dates, categories and rule text. Inspect any file before sharing.

The extension checks a weighted or total-points calculation against the published grade before showing projections. Differences outside visible rows are labeled and held constant unless edited. Unsupported combinations pause projections. The actual grade always comes from Aeries.

The gradebook opens with Aeries totals. Enter **Edit** or click a score to see drop rules. When the written rules disagree with the published totals and a unique drop count matches both totals, you can switch between **Aeries** (default) and **Written rules** (counts every listed rule). The extension remembers your choice locally for that student, class, term and category in Edit only. **Done** returns to Aeries totals. Try it in the sample engineering class.

Estimates can differ from the teacher's grade, especially with hidden settings or rounding. Unsupported layouts leave Aeries available. If a page looks incomplete, use **Original**, confirm the class and term, and refresh.

## Tests for contributors

Use Node.js 22 or newer for `node --test tests/grades.test.js`. The browser checks in `tests/browser.cjs` require Playwright and its Chromium browser. With those available, run `node tests/browser.cjs` from the project folder. They load the unpacked extension in a temporary profile and intercept portal requests with sample HTML. They do not verify signed-in Fremont pages.

The project uses plain JavaScript and CSS. The page reader lives in `reader.js`, calculations in `grades.js`, storage in `tracking.js`, and rendering in `view.js` and `gradebook.css`. `content.js` handles page changes and `files.js` handles optional local test files.
