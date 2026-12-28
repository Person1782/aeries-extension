# Local navigation search

## What runs

- `reader.js` reads visible links in navigation, sidebar and menu containers only while the field is active. It accepts same-origin student ASPX pages and six familiar submenu headings using Aeries' existing no-op link and click handler. It skips hidden and disabled items, downloads and sign-out. It rechecks the destination before clicking the original element. The sidebar is the source of availability. The extension cannot independently verify server-side permissions.
- `navigation.js` normalizes labels and compares words directly. For a short menu, a one-edit check with adjacent swaps avoids pulling in Fuse.js. Exact titles win, then title prefixes, title word matches, title typos, description word matches and description typos. Each term must match. The weakest match sets the tier. More title matches and then shorter labels break ties. Unknown school labels get spelling search only.
- `page-search.js` shows up to six results. It skips inference for title prefixes, full result lists, very short or non-English-alphabet queries and queries containing a word from the active student's name. Other queries wait 160 ms after typing. Only the normalized query and recognized catalog keys go to the local worker. Menu labels and descriptions render via textContent. A revision check discards late replies after typing, blur, Escape or menu changes. New results append without moving the selection.
- `search-worker.js` is a [Manifest V3 extension service worker](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/basics). Its small packaged scripts use static imports via `importScripts`. A single promise opens `potion.bin` on the first eligible request across tabs, and a failed load can retry. The model is private to the extension. There are no remote scripts, WASM, extra permissions, or [CSP changes](https://developer.chrome.com/docs/extensions/reference/manifest/content-security-policy). [Chrome can stop an idle worker](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle), so a later query can pay initialization again.
- `semantic.js` uses the model's English WordPiece tokens, dequantizes only the rows it needs and normalizes their sum. It caches one vector per recognized title plus description for the worker lifetime. It ranks only eligible keys by cosine similarity. Results must score at least 0.50 and fall within 0.07 of the best qualifying hit. These are conservative heuristics tested on the sample queries, not probabilities. For example, vaccines matched Immunizations near 0.81 while pizza delivery peaked near 0.34. Semantic hits supplement spelling matches without averaging the two scores. Short ambiguous terms and uncommon school jargon can still miss.

## Model provenance

The shipped `potion.bin` is an int8 derivative of MinishLab's [potion-base-2M](https://huggingface.co/minishlab/potion-base-2M/tree/389b9f64be5aa4ae7a6bc6fe95ef20ce485ae5da), under the [MIT license](LICENSE). We keep the English alphabetic pieces and one float32 scale per 64-dimensional vector. The vocabulary and weights share one file. The extension needs no build step or first-run download.

Optional reproducibility check for maintainers, run from the repository root with Node.js 22+ and curl. The packer checks the source hashes and rewrites only the packaged model.

```sh
source_dir="$(mktemp -d)"
revision=389b9f64be5aa4ae7a6bc6fe95ef20ce485ae5da
for file in model.safetensors vocab.txt
do
  curl -fsSL "https://huggingface.co/minishlab/potion-base-2M/resolve/$revision/$file" -o "$source_dir/$file"
done
node model/pack.cjs "$source_dir"
git diff --exit-code -- model/potion.bin
```

## Verify the feature

Run in a full Git checkout. The browser tests require Playwright with its Chromium build. Each test opens a temporary profile with intercepted, synthetic portal pages. No signed-in session is needed.

```sh
node --test tests/grades.test.js tests/navigation.test.js
node --test tests/semantic.test.js
npm install --no-save --package-lock=false playwright@1.65.1
npx playwright install chromium
node tests/browser.cjs
node tests/navigation-browser.cjs
node --expose-gc tests/navigation-bench.cjs
```

For a live check, load the branch unpacked in a separate Chrome profile. Sign in at Fremont and check Dashboard, Gradebook Summary and Gradebook Details. Compare results with visible links, try a collapsed section, switch students if available and test the native search and assignment filter. School-specific markup, translated labels, access rules and actual Chromebook latency need live verification. The current match patterns and gradebook mount conditions are unchanged.

## Reference measurements

Apple M1 Pro, macOS 26.6.2, headless Chromium 159.0.8154.6, Playwright 1.65.1 and Node 24.21.0. The benchmark alternated eight fresh profiles per build with three repeat navigations each. It compared the base commit `79a1b23` and this branch on the same synthetic summary. Values below are medians in milliseconds. First visit values include extension startup noise. They measure from navigation start to the end of view mounting or the first spelling result in the DOM. These samples exclude real portal and district network delays.

| Measurement | Base | Search branch |
| --- | ---: | ---: |
| First visit, gradebook mounted | 33.8 | 40.1 |
| Repeat visit, gradebook mounted | 11.4 | 11.8 |
| First visit, focused with spelling result | — | 49.3 |
| Repeat visit, focused with spelling result | — | 13.8 |

Typing and synchronous layout took 0.1 ms median and 0.2 ms p95 over 960 simulated input events. The first semantic request in an already registered worker took 178.8 ms end to end, including a 160 ms debounce. Local model open and parsing took 13.3 ms and the first index plus ranking took 1.3 ms. Reusing the in-memory model took under 0.001 ms, warm ranking averaged 0.023 ms per query in batches of 1,000, and the warm end-to-end median was 163.0 ms. Cold means an uninitialized model, with no attempt to evict the OS file cache. Timing excludes the next screen paint. The model occupies 2,007,917 bytes, or 1,816,487 gzipped. The encoder added about 3.8 MB of retained Node heap and array buffers after garbage collection. This is a proxy for model memory, excluding browser overhead and transient allocations.

For comparison, a separate headless browser trial used [quantized MiniLM](https://huggingface.co/Xenova/all-MiniLM-L6-v2/tree/751bff37182d3f1213fa05d7196b954e230abad9) via [Transformers.js](https://huggingface.co/docs/transformers.js/en/custom_usage) 3.8.1, single-threaded WASM with locally supplied assets. Weights took 22.97 MB, tokenizer and configuration 0.71 MB, and the JS and ONNX runtime 22.53 MB. The total was 46.21 MB uncompressed, 21.34 MB gzipped. Three fresh page trials took about 0.83 seconds median to initialize plus 0.17 seconds to index the catalog. Warm inference took about 3.7 ms per query. The WASM linear memory buffer grew to 79.6 MB. This measures allocated capacity, not process RAM. Different runtimes and local routing limit direct timing comparisons. MiniLM and its dependencies are excluded from the branch.
