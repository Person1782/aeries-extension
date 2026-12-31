# Aeries Enhanced privacy policy

Updated December 30, 2026

Aeries Enhanced is an independent browser extension for the Fremont Unified student portal. It helps you read your gradebook, see new work, and estimate grades, term GPA and cumulative GPA. It has no developer-operated server, advertising, analytics, or account system.

## What the extension reads

Aeries Enhanced works on the Dashboard, Gradebook Summary and Gradebook Details pages at `fremontusd.aeries.net/student/`. It reads the student name and school shown by the portal to separate records and match the school’s course list. It reads the school year, terms, periods, course titles and codes, teacher names and school email links, and gradebook content such as assignment names, IDs, dates, scores, categories, weights, rules, missing work and overall grades.

This information lets the extension display classes, calculate estimates and compare the latest grades with the previous visit. It uses the existing Aeries session. It does not read your password or extract sign-in cookies. The sample gradebook uses fictional data and works without a student account.

When you use the enhanced Dashboard, Gradebook Summary or Gradebook Details, the extension automatically requests the Transcripts page from the same Fremont Aeries portal. It checks the student name and reads the school year, term, grade level, letter grade, attempted credits and repeat code to estimate your GPA for grades 9–12. It uses course names and IDs to match an edited class to a transcript entry and count earlier honors bonuses against UC’s limit. It reads your grade level from the student header when available. It calculates the result in the tab and does not save your transcript or cumulative GPA.

## What stays on this device

The extension uses local browser storage for the latest assignment scores and possible scores, recent changes, grade comparisons, unread markers, and the school year. It stores school and course settings, such as class order, colors, grading-rule preferences, and GPA level and credit corrections. It uses hashed identifiers to match students, courses and assignments across visits. Hashing replaces the original text with a code. These records should still be treated as private.

The extension does not save student names, teacher contact details or assignment text in its automatic grade snapshots. Trial grades and hypothetical assignments stay in the open page unless you choose to save a draft. They are never submitted to the school.

You can save up to three drafts per class and term. The extension encrypts drafts in local browser storage. Each draft contains its name and your edits, which can include category names, weights, drop choices, assignment names or IDs, due dates, original and simulated scores, and any assignments or categories you added. Original values help detect changes when you reopen a draft. Use the menu beside a draft to delete it.

The latest comparison replaces the previous snapshot for that class. Other saved records can remain until the extension is removed. The extension does not sync them between browsers. Signing out of Aeries or switching to Original view does not erase them. Use a separate browser profile on a shared device. To delete the extension’s local data, remove Aeries Enhanced from that browser profile. This does not change school records.

## Network access and sharing

The dashboard may request Gradebook Summary from the same Fremont Aeries portal over HTTPS. Opening a class uses the portal’s own pages and sends the class, term, period and view selection to Aeries. The extension calculates estimates locally with bundled course lists.

The developer receives no student or gradebook data. The extension does not sell data, send it to analytics or advertising services, or share it with other third parties. If you choose an external link, such as the UC course list or district grading guide, your browser contacts that site under its own privacy policy. The extension does not attach grades or student names to those links.

Aeries Enhanced uses information received from Google APIs in accordance with the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/policies), including its Limited Use requirements.

## Questions

Use the support contact on the Chrome Web Store listing or the [project issue tracker](https://github.com/Person1782/aeries-extension/issues) for general questions. The issue tracker is public. Never post names, grades, screenshots of school records, passwords or login links there.
