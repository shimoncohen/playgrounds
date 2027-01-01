# Team courses: course page render time against the Trophy Room

**TLDR**
- The course page's median first render is 25.2 ms and its median painted time is 36.2 ms.
- The Trophy Room's median first render is 31.1 ms and its median painted time is 44.1 ms. The render ratio (course page over Trophy Room) is 0.81, so in this run the course page renders no slower than the Trophy Room.
- This is informational: no limit is set. The numbers come from `file://` in Playwright's Chromium on one machine, so they are lower than on the deployed site.
- Spread over 7 measured runs per page: render 16.4 to 30.5 ms (course page) and 30.3 to 39.9 ms (Trophy Room). The ranges touch at about 30 ms, so a difference of a few milliseconds is within the noise.

Contents: results table, method, raw output.

## Results

| Page | Runs | Render median (ms) | Render min–max | Painted median (ms) | Painted min–max |
| --- | --- | --- | --- | --- | --- |
| course page | 7 | 25.2 | 16.4–30.5 | 36.2 | 32.1–41.1 |
| Trophy Room | 7 | 31.1 | 30.3–39.9 | 44.1 | 41.6–50.8 |

Seed used (fixed data, no random input), the same storage on both pages:
- Course `new-teammate`, "New teammate path", with 8 steps, stored under `playgrounds-courses-v1`.
- Shell quest save: 59 keys, `0.0` to `7.6`.
- DS quest save: 5 keys, `0.0`, `0.1`, `0.4`, `1.1`, `2.0`.
- Script quest save: 3 keys, `0-0`, `0-1` and `0.2` (the wrong separator).
- Expected result: `65 of 348 missions done` on the course page, and 3 started quests on the Trophy Room.

Metrics, both in milliseconds from navigation start:
- **Render:** the moment right after the page's own `app.js` task has put its content in the document. For the course page that is the course view's steps and the list item; for the Trophy Room it is the first `section` in `#room`. It includes fetching and parsing the HTML, CSS and earlier scripts from disk.
- **Painted:** the time when the first animation frame after render has run and a zero-delay timer set inside that frame has fired.

## Method

- Command: `node tests/courses/measure-render.mjs`. It exits 0 only when its own checks hold, for every run including the warm-ups: no page errors; on the course page `.overall` reads exactly `65 of 348 missions done`, there are 8 steps and 1 list item; on the Trophy Room exactly 3 programming quests are not "Not started"; and `render` and `painted` are numbers with `render > 0` and `painted >= render`. A slow timing never fails it. A Chromium that cannot launch exits 1.
- Loading: each run opens its page from disk over `file://` in a fresh browser context, so nothing is cached between runs. The Google Fonts hosts are aborted, and the script opens no other network connection. Each page gets one discarded warm-up, then seven measured runs, interleaved (course page, Trophy Room, course page, ...) so drift hits both equally.
- The timing is taken in the page by a `MutationObserver` that is added before any page script runs, so no polling noise is added from Node.
- The Google Fonts stylesheet sits in `<head>` on both pages, so their body scripts wait for its aborted request. That wait is inside both `render` numbers as a fixed cost both pages pay.
- No request reaches the network, preconnect hints aside. The `<link rel=preconnect>` tags may resolve DNS without passing through the script's route handler.
- The `responseEnd` and `DOMContentLoaded start` values at the end of each raw line are the navigation entry's `responseEnd` and `domContentLoadedEventStart`. They are printed to show that `render` falls after the HTML arrived and before the document finished parsing. On the course page `painted` follows DOMContentLoaded closely, so the painted comparison says little about the page's own render.
- Why `file://`: no server or port, the same approach as `measure-file.mjs`, deterministic, and this is a comparison between two pages. The cost is that it skips network and transfer time, and `courses/` adds `index.html` to its links on `file:` (`courses/app.js:101`), which does not affect render. A deployed-site number needs a separate run.
- Why the seed is copied: `EXAMPLE_COURSE` and `seedSaves` come from `tests/smoke.mjs`, which exports nothing. The script uses `seedSaves` rather than `TROPHY_SEED` because the example course names no Python or Trigonometry quest. If the seed in `tests/smoke.mjs` changes, refresh the copy by hand; nothing in CI runs this script, so its `65 of 348` check is the only warning.
- Only Playwright's Chromium (158.0.8127.18) is measured, no Firefox or Safari.
- A rerun gives different numbers; the spread above shows how far one run moves. The numbers here are one run's.
- Refresh: rerun the command and replace the table and the raw output.

## Raw output

```
Browser: Chromium 158.0.8127.18
Seed (fixed data, no random input): course new-teammate "New teammate path", 8 steps
Quest saves: shell-quest 59 keys 0.0-7.6; ds-quest 5 keys 0.0, 0.1, 0.4, 1.1, 2.0; script-quest 3 keys 0-0, 0-1, 0.2 (wrong separator)
Expected on the course page: 65 of 348 missions done; Trophy Room: 3 started quests
Runs per page: 1 discarded warm-up, 7 measured, interleaved
courses run 1: render 16.4 ms, painted 32.5 ms (responseEnd 1.7 ms, DOMContentLoaded start 32.5 ms)
trophy run 1: render 30.3 ms, painted 41.6 ms (responseEnd 1.7 ms, DOMContentLoaded start 41.6 ms)
courses run 2: render 17.7 ms, painted 32.1 ms (responseEnd 2.2 ms, DOMContentLoaded start 32.1 ms)
trophy run 2: render 30.5 ms, painted 42.1 ms (responseEnd 2.4 ms, DOMContentLoaded start 43.4 ms)
courses run 3: render 21.8 ms, painted 38.0 ms (responseEnd 2.8 ms, DOMContentLoaded start 38.1 ms)
trophy run 3: render 39.9 ms, painted 50.8 ms (responseEnd 3.7 ms, DOMContentLoaded start 49.5 ms)
courses run 4: render 25.2 ms, painted 33.8 ms (responseEnd 2.6 ms, DOMContentLoaded start 33.8 ms)
trophy run 4: render 32.3 ms, painted 44.1 ms (responseEnd 2.9 ms, DOMContentLoaded start 45.6 ms)
courses run 5: render 26.9 ms, painted 36.2 ms (responseEnd 2.1 ms, DOMContentLoaded start 35.0 ms)
trophy run 5: render 31.6 ms, painted 48.9 ms (responseEnd 2.7 ms, DOMContentLoaded start 50.5 ms)
courses run 6: render 30.0 ms, painted 38.5 ms (responseEnd 2.1 ms, DOMContentLoaded start 38.5 ms)
trophy run 6: render 30.6 ms, painted 47.0 ms (responseEnd 1.6 ms, DOMContentLoaded start 48.2 ms)
courses run 7: render 30.5 ms, painted 41.1 ms (responseEnd 2.8 ms, DOMContentLoaded start 41.2 ms)
trophy run 7: render 31.1 ms, painted 41.8 ms (responseEnd 1.9 ms, DOMContentLoaded start 43.2 ms)

Render median, course page / Trophy Room: 0.81

| Page | Runs | Render median (ms) | Render min–max | Painted median (ms) | Painted min–max |
| --- | --- | --- | --- | --- | --- |
| course page | 7 | 25.2 | 16.4–30.5 | 36.2 | 32.1–41.1 |
| Trophy Room | 7 | 31.1 | 30.3–39.9 | 44.1 | 41.6–50.8 |
```
