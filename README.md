# Aeries Enhanced

A Chrome extension for Fremont Unified's student gradebook. It runs directly on the dashboard, Gradebook Summary and Gradebook Details pages at `https://fremontusd.aeries.net/student/`. The on-page **Original** switch brings back the school's controls. Edits stay in the current tab unless you save a draft.

## Try it with sample grades

Open `preview.html` in a browser. Click the dash in the **Writing prompt 2** score and type **18**. The sample projection changes from 97.45% to 97.04%. Click **Reset all** to undo it. **All classes** opens the sample dashboard. The sidebar and Original view are illustrative. The preview works offline and resets on reload.

## Load it in Chrome

1. If you downloaded a ZIP, unpack it into a folder you will keep. If you already have this project open in VS Code, use the project folder directly.
2. Visit `chrome://extensions`. Turn off Aeries Grades+ while using Aeries Enhanced. Both extensions change the same parts of the page.
3. Turn on **Developer mode**, select **Load unpacked** and choose the folder containing `manifest.json`.
4. Reload the Fremont student dashboard or gradebook. You can switch between **Original** and **Enhanced** on the page. To pick up code edits, click **Reload** on the extension card and refresh the Aeries tab.

No build step, account setup or package installation is needed to run the extension. If a managed device has disabled **Load unpacked**, the standalone sample preview still works.

## Using the gradebook

- Drag a class row onto another row in the dashboard or Gradebook to move it there. With a class name focused, **Alt + ↑ / ↓** moves it one place. Filtering by term leaves hidden classes in place. Your order is saved on this browser per student and school year. **••• → Reset class order** restores the original list.
- Choose a term on the class list. Click a class name to open it, or choose its missing or new count to filter the assignments. The class title opens the Aeries course selector.
- The class picker, term and grade stay visible as you scroll. **Edit** shows the projected letter and percentage beside the actual grade. Scroll to the top for settings and the **Original** switch.
- The actual letter comes from Aeries. For changes, the projected letter uses the displayed percentage and estimates A at 93%, A− at 90%, B+ at 87%, B at 83%, and the same pattern through D− at 60%. Your teacher’s cutoffs may differ.
- Open an assignment name to see its dates, description and teacher notes when present. This also clears its blue new-work dot. Column headings sort within categories. In **Grade history**, move left or right anywhere across the chart or tab through the dots to see assignments by due date. Click outside or press Escape to close it.
- **Impact** shows how much the assignment changes your course grade. For example, going from 91% to 92% displays as **+1%**. For a simulated change, it compares the scenario to the same scenario with just that edit reversed. A drop rule can move to another row.
- Click a date or empty space in a row to select the earned score. Click a specific value to edit the maximum, **Percent**, **Impact** or category weight. **+ Assignment** starts in the maximum score field. Press **Enter** there to select the earned score. Use **← / →** to move across the numeric fields and **↑ / ↓** to move through visible rows in the same column.
- Entering **85%** on an assignment worth 20 sets the score to **17/20**. Entering **+0.5%** under **Impact** finds a score that raises the course grade by that amount, keeping other edits fixed. The calculation uses unrounded scores. Some targets require extra credit or negative scores, and some are impossible under the grading rules.
- **Edit** also opens the controls for adding a category. A blank restores the recorded value. A typed zero counts. The change under the projection compares all edits with your starting grade. Choose **Done** or press **Escape** to discard the scenario. When a dialog is open, **Escape** closes it first. Press **↓** from **Edit** or **Done** to reach the first score, then **↑ / ↓** to follow the visible assignments across categories. Switching classes or reloading also discards temporary edits.
- Earned points can be negative. For a penalty that removes two points without adding to the total possible, enter **-2 / 0** in a category with graded work. Possible points and category weights must be zero or higher.
- Open **••• → Class colors** on the dashboard or **••• → Change class color** in a course. Choose a swatch, use **Custom color**, or select **Reset to default**. A class color carries through to the pinned header, categories and history graph. The grade and impact colors stay independent.
- **Color scheme** starts on **By class**. Choose **Classic** to remove subject tints, **Cobalt** or **Navy** for a shared palette, or **Custom** for one accent across classes. Choosing a class color switches back to **By class**. The three-dot menu also has appearance and zero highlighting.

The defaults use subject names and abbreviations. Math starts red, English blue, science green, history orange and world languages purple. These are starting choices informed by [The JAMS Journal](https://resources.finalsite.net/images/v1759248179/smmusdorg/tm5r25xodthhzametuvo/jamsjournal0625.pdf#page=10), [The Johnsonian](https://mytjnow.com/2020/09/16/what-color-is-english/) and [The Prowler](https://qohsjournalism.wordpress.com/what-color-is-each-subject-according-to-qo/). Individual schools disagree. Engineering starts teal, arts pink, PE gold and unrecognized courses indigo.

## Saved drafts

1. Edit a score and choose **Save draft** or press **Ctrl+S** (**⌘S** on Mac). You can keep the suggested name or type your own.
2. **Drafts** appears next to **Edit** after the first save. Open it to compare projected grades. Pick a draft to keep editing. **Done** and **Escape** leave saved copies alone.
3. Use **•••** beside a draft to rename or delete it, or replace it with your current edits. Each class has room for three drafts per term. A fourth save asks which one to replace.

Drafts use the grades on the current page, so new assignments count when you come back. If a teacher changed a score you edited, **Review** shows the new and simulated scores before you load the draft. The extension skips edits it can no longer match safely, such as an assignment that changed from 20 to 50 possible points.

Saved drafts stay in this browser profile. Aeries needs to identify the student, class, period and term for saving to work. The offline sample keeps drafts only until you reload.

## GPA calculator

The dashboard, Gradebook Summary and each class show **Cumulative GPA**. In a class it stays beside the term and period as you scroll and edit. Click the number for a breakdown by term. From the class list, choose **Term GPA** to see the selected term’s estimates and try different grades. You can switch terms inside the calculator without changing the class list. The preview includes sample transcript records, AP and Honors classes.

- **Cumulative GPA** uses final letter grades on your Aeries transcript for grades 9–12. Your term selection and edits leave this value unchanged.
- **Projected GPA** appears after the arrow when your edit changes the class’s GPA points. An A− to an A counts the same. An A− to a C+ changes the estimate. The projection replaces a matching grade from that semester or adds this class alone if it hasn’t posted, assuming five credits when needed. Click the GPA to check the assumption. Resetting the edit removes the projection.
- The cumulative estimate uses the 4.0 scale without honors bonuses. A 10-credit course counts twice as much as a 5-credit course. An F contributes zero grade points and its attempted credits still count. The calculator skips courses with no attempted credits and follows the [Aeries repeat codes](https://support.aeries.com/support/solutions/articles/14000071849-adding-editing-a-student-s-transcript). Your official GPA may differ if the school applies [additional rules](https://support.aeries.com/support/solutions/articles/14000080546-gpa-calculation) that the transcript page doesn’t show.
- **Unweighted GPA** in the term calculator counts each class with a posted letter grade once. A−, A and A+ each count as 4.0. Missing letters, pass/fail marks like P and NP, and percentages without letters are skipped. An F counts as zero. Your school transcript gives your official GPA. See the [FUSD grading scale](https://fremontunified.org/american/wp-content/uploads/sites/4/2023/07/AHS-STUDENT-HANDBOOK-AND-PLANNER-2023-2024.docx.pdf#page=8).
- **UC/CSU weighted** is a term estimate. The calculator reads the school from Aeries and displays it beside the UC list and FUSD grade scale. If Aeries does not identify the school, a picker appears. The extension looks up the course code, name or abbreviation for that campus. A class can be called Honors at school and still receive standard UC credit.
- **Approved** adds one for A, B or C while honors points are available. D and F earn no bonus. **Standard** counts the letter grade alone. **Exclude** leaves the class out of the weighted estimate, for example when the district lists PE as outside A–G (college prep courses).
- **Review** means the name, code, year or credit could not be confirmed. These classes count as Standard for now. Use the school's UC course list link to check, then choose the level and credit. **Use default** appears only while your choices differ from the school list. Select it to restore the original settings for that class.
- The weighted estimate uses [UC’s California honors cap](https://admission.universityofcalifornia.edu/admission-requirements/first-year-requirements/gpa-requirement.html) of eight bonus points across grades 10 and 11, including at most four from grade 10. Summers after grades 9 and 10 count toward grade 10. The summer after grade 11 counts toward grade 11.
- Earlier semesters use points first. For example, four sophomore points and three junior fall points leave one for junior spring. Only the selected term’s grades go into its average. The calculator checks earlier transcript entries against the selected school’s UC lists, including 2024–25 and 2025–26. If an earlier term this school year hasn’t posted, it uses visible gradebook marks. Missing records, a change of school or an unrecognized course can affect the estimate. UC and [CSU](https://www.calstate.edu/apply/gpa-calculator) calculate official admissions GPAs separately.
- **What if** lets you try A, B, C, D or F without changing Aeries. The calculator treats B+ and B− as B. The gradebook keeps the exact posted grade. The suggestion compares raising each current grade to an A. It picks the biggest unweighted increase and uses the weighted increase to break a tie. **Reset grades**, closing the calculator or pressing **Escape** discards the trial grades.
- `reader.js` reads letters, course codes and the school when visible. `courses.js` matches the class to the school list. `gpa.js` converts letters to numbers and averages them. Change `scale` there to adjust the values. `view.js` and `gradebook.css` display the results. `tracking.js` keeps the school choice and manual corrections on this browser, separated by student, school year and class when those details are available.

### Course lists

The bundled `catalog.js` contains 344 listings from the [FUSD high school directory](https://fremontusd.com/catalog-images/fusd-hs-catalog.html) and 1,139 course entries across [UC's nine Fremont school lists](https://hs-articulation.ucop.edu/agcourselist/institution/358/schools) for 2026–27. A course offered at several schools has an entry at each. The extension does its matching locally on the dashboard and Gradebook Summary. It never sends student data to the catalog providers.

Only a match on the selected school's UC list can automatically add the bonus. When the year is missing, the calculator uses the bundled year shown in the panel. A different year, a teacher's custom title or conflicting entries may require manual review. No catalog can predict every name a teacher might use.

To refresh the bundled data as a maintainer, check the schools and academic year in `scripts/update-catalog.py`, then run `python3 scripts/update-catalog.py` with curl available. This downloads the public sources only. Review the changes to `catalog.js`, check changed counts and conflicts in `tests/catalog.test.js`, and run the tests. Students do not need to run this script.

## Category volatility

Hover over a volatility label or focus it with **Tab**. The highest current volatility is highlighted. Low is below 5%, Medium starts at 5%, and High starts at 10%. Change `MEDIUM_VOLATILITY` and `HIGH_VOLATILITY` at the top of `view.js` to adjust those limits.

Volatility measures the share of a category held by one average-sized assignment. For 10 assignments worth 100 points together, the average is 10 points. That's 10% of the category. If the category is worth 25% of the class, its class impact is 2.5%. In a total-points class, the same 10 points are divided by the whole class's possible points. The actual change from a new zero depends on your grade and whether that assignment is already in the total.

- `grades.js` divides the average possible points by the category total. This simplifies to 100% divided by the assignment count. A graded zero counts. Excused work, dropped rows and zero-point extra credit stay out. Multipliers change the possible points. Replaced scores still count.
- The label uses graded work. One counted assignment represents the whole category and two represent half each on average. Both show **High volatility**. Only a category with no counted assignments shows **Not enough data**. A separate estimate includes ungraded work with known point values and keeps current drops fixed.
- `view.js` updates the labels when you edit. Searching and sorting leave the calculation alone. `gradebook.css` keeps the labels small and shows a short explanation on hover or focus. Everything is calculated locally.

## Confidence and privacy

The dashboard can read the signed-in Aeries summary. The enhanced Dashboard, Gradebook Summary and Gradebook Details views automatically request your transcript from the same portal. The extension calculates the estimate in the tab without saving your transcript. Class selection uses the portal's own menu. Simulated scores are never sent to Aeries. There is no analytics service, remote database, background polling or password collection.

Local tracking starts on the first readable class visit. Reopening the class compares its assignments and marks to the last observation. The dashboard reflects the most recent class check. Each browser profile has separate history. There is no sync across Chromebooks. Class colors are local preferences keyed by student, class, term and period. They also work when tracking was previously disabled. Missing student or class details, duplicate assignment identifiers or an incomplete list can suspend comparisons.

Chrome local extension storage holds preferences, hashed identifiers, the latest scores, changes and unread markers. Treat this as private data. Existing tracking preferences are preserved when you update the extension.

The extension checks a weighted or total-points calculation against the published grade before showing projections. Differences outside visible rows are labeled and held constant unless edited. Unsupported combinations pause projections. The actual grade always comes from Aeries.

The gradebook opens with Aeries totals. Enter **Edit** or click a score to see drop rules. When the written rules disagree with the published totals and a unique drop count matches both totals, you can switch between **Aeries** (default) and **Written rules** (counts every listed rule). The extension remembers your choice locally for that student, class, term and category in Edit only. **Done** returns to Aeries totals. Try it in the sample engineering class.

Estimates can differ from the teacher's grade, especially with hidden settings or rounding. Unsupported layouts leave Aeries available. If a page looks incomplete, use **Original**, confirm the class and term, and refresh.

## Tests for contributors

Use Node.js 22 or newer for `node --test tests/*.test.js`. The browser checks in `tests/browser.cjs` require Playwright and its Chromium browser. With those available, run `node tests/browser.cjs` from the project folder. They load the unpacked extension in a temporary profile and intercept portal requests with sample HTML. They do not verify signed-in Fremont pages.

The project uses plain JavaScript and CSS. The page reader lives in `reader.js`, calculations in `grades.js`, storage in `tracking.js`, and rendering in `view.js` and `gradebook.css`. `drafts.js` finds the edits in a draft and matches them to the latest assignments. `content.js` handles page changes.
