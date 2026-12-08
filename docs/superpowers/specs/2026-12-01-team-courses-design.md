# Team courses: design

Date: 2026-12-01. Status: approved design, nothing built yet. Issue: #370.

**Contents:** [TLDR](#tldr) · [Goal](#goal) · [Scope](#scope) · [How the parts fit](#how-the-parts-fit) · [Terms](#terms) · [Decisions](#decisions) · [Acceptance criteria](#acceptance-criteria) · [Course file](#course-file) · [Link format](#link-format) · [Deep links](#deep-links) · [Storage](#storage) · [Progress](#progress) · [Course page and builder](#course-page-and-builder) · [Names file](#names-file) · [Safety of untrusted data](#safety-of-untrusted-data) · [Observability](#observability) · [Performance](#performance) · [Data and rollback](#data-and-rollback) · [UI](#ui) · [API contract](#api-contract) · [Repo touch points](#repo-touch-points) · [Rules this design follows](#rules-this-design-follows) · [Alternatives](#alternatives) · [Follow-ups left out](#follow-ups-left-out) · [Delivery order](#delivery-order) · [To be confirmed](#to-be-confirmed)

## TLDR

- A team picks parts of the playgrounds, in order, and sends a new teammate a file to load or a link to open. The teammate sees the course as a list of steps with progress taken from their own saves, and each step opens the right chapter and mission in the right quest.
- A course is JSON (`format: playgrounds-course`, `version: 1`, 1-based numbers). The same course travels as a file or as a link (`#course=z.<payload>`, deflate-raw plus base64url, with a plain `j.` fallback). Neither carries progress.
- Progress is derived from the quests' existing saves, so no per-course record exists. The only new stored data is one key, `playgrounds-courses-v1`, holding the loaded courses.
- A new `courses/` page lists, loads and shows courses, and has a builder tab. A new DOM-free `shared/courses.js` holds the parsing, validation, encoding and progress logic.
- Each of the 10 programming quests gets a few-line `#at=<chapter>.<mission>` reader, so a step can open an exact mission through the quest's own setup path.
- The site stays static, with no build step and no new dependency.

Options for where courses live (see [Alternatives](#alternatives) for the rest):

| Option | Needs | Gives | Main limit |
|---|---|---|---|
| **New `courses/` page, derived progress, hash link, per-quest `#at=` readers (chosen)** | The plumbing edits in [Repo touch points](#repo-touch-points) and ten small quest edits | A page for load, view and build; a stable address; a progress view that always agrees with the quests | Giving `goChapter` an optional argument in Shell and Harbor touches code that every mission jump uses |
| Zero quest edits: the course page writes the quest's resume position into its save, then opens the quest | The page must know ten save shapes (Script's `chap` and `cur`, Harbor's `v`, `d`, `k` rule at `shared/trophies.js:13`, Shell's file-system state) | No change to any quest; the quest's boot already runs its setup | One shape change silently breaks courses, it breaks the "never writes a quest key" contract, and a partial write could damage a learner's save |
| Course section in the Trophy Room | File loading, a store and a builder (more than one concern) | Fewest edits: `trophy-room/` is already published, matched by `nav.js`, and in the test lists | The Trophy Room is a read-only view with no storage, and its spec puts sharing out of scope (`docs/superpowers/specs/2026-11-06-trophy-room-design.md:24`); any change in `tests/trophy/` runs all of CI (`tools/ci-plan.mjs:26`) |

## Goal

A team picks parts of the playgrounds, in order, and sends a new teammate a file to load or a link to open. The teammate sees the course as a list of steps with progress taken from their own saves. Each step opens the right chapter and mission in the right quest. The site stays static, with no build step and no new dependency.

## Scope

**In**
- A course file format and a link format that carry the same course.
- A DOM-free module `shared/courses.js` for parsing, validation, encoding and progress.
- A course page `courses/` where a learner loads a file, opens a link, sees courses and progress, and opens steps.
- One new storage key for the learner's loaded courses.
- A `#at=<chapter>.<mission>` deep-link reader in each of the 10 programming quests.
- A builder tab on the course page: pick quest, chapters or tier, mission ranges or mission numbers counted across the quest; order steps; download the file; copy the link.
- A landing-page button, the nav back link on the course page, and the tooling and CI edits that make the new folder published, tested and checked.
- This spec, which merges before any code (`AGENTS.md:99`).

**Out** (each is a possible follow-up, see [Follow-ups left out](#follow-ups-left-out))
- Math tracks: their chapters have string ids and a different link (`math/track.js:176-185`), and the catalog has no ids for them.
- Sync across browsers, accounts, teams, or any server.
- Per-course progress records.
- In-quest "back to course" or "next step".
- Editing a stored course in the builder.
- Step notes, deadlines, ordering locks, hiding quick-fire.
- claude.ai artifact bundles for the course page. It is not bundled, like the Trophy Room and math.

Pieces that are useful alone:

| Piece | Useful alone? |
|---|---|
| This spec | Yes, it is the contract the rest follows. |
| `shared/courses.js` plus engine tests | Developer-only; unblocks the rest. |
| Course page | Yes. Teams hand-write JSON, and steps open the quest at its own start or resume point. |
| Deep-link readers (three groups) | Yes. Any `#at=` link opens a mission, and a quest without the reader ignores it. |
| Names file and builder | Needs the course page; makes authoring usable. |
| Tooling and CI plumbing | Needed with the folder, not useful alone. |

## How the parts fit

```mermaid
flowchart LR
  subgraph Author
    B["Builder tab: quest, tier, chapters, missions"]
    HW["Hand-written JSON"]
  end
  B --> F["Course file (playgrounds-course v1)"]
  HW --> F
  B --> L["Course link: #course=z.payload"]
  F --> P["courses/ page"]
  L --> P
  LAND["Landing page: Team courses button"] --> P
  P -->|"validate, caps, textContent only"| S["localStorage: playgrounds-courses-v1"]
  CAT["shared/catalog.js"] --> P
  NAMES["shared/catalog-names.js: names for 10 quests, tiers for 4"] --> B
  SAV["Quest saves (read only)"] -->|"Trophies.readSave + doneUnits"| P
  P -->|"Open step: quest href + #at=C.M"| Q["Quest page"]
  Q -->|"reader opens the mission through the quest's own setup"| M["Chapter C, mission M"]
  Q -.->|"writes resume position only"| SAV
```

Notice that the course page only reads the quest saves, and writes only its own key. The one thing a quest writes after a step opens is its resume position.

## Terms

- **Course:** a team-made, ordered list of steps over parts of the playgrounds. The UI writes "Team course" because "course" already means a quest's own content in the README (`README.md:122,145`).
- **Step:** one entry of a course: a whole quest, a chapter range, or a mission list inside one chapter.
- **Unit:** one mission, addressed as quest, chapter and mission position; the only stable way to point at a mission from outside.
- **Course file:** a JSON file with `format: playgrounds-course` that a learner loads through a file picker.
- **Course link:** a URL whose hash (`#course=...`) carries the whole course, compressed when the browser supports it.
- **Course page:** the new `courses/` page where a learner loads, views and continues courses, with a builder tab for authors.
- **Builder:** the authoring tab of the course page: pick quest, tier, chapters, mission ranges or mission numbers across the quest, order steps, download the file, copy the link.
- **Names file:** `shared/catalog-names.js`, loaded only by the course page: chapter names for all ten programming quests and tier ranges for Shell, TypeScript, Script and Harbor.
- **Deep link:** `#at=<chapter>.<mission>`, a hash a quest page reads at start-up to open one chapter and mission, numbered as the learner sees them (1-based).
- **Derived progress:** course progress worked out on every visit from the quests' existing saves, with nothing recorded per course, the way the Trophy Room works.
- **Skip count:** for a step, the number of missions of its quest that come before its first mission and that no earlier step covers; it drives the skip note.
- **Continue target:** the first available step with an unfinished mission, and inside it the first unfinished mission; where the Continue button points.
- **Catch-up setup:** the own-action rule (`AGENTS.md:44-45`): when a learner jumps to a mission out of order, the game creates what earlier missions would have made.
- **Pristine rule:** the check in `shared/progress.js` that treats an empty save as safe to overwrite with a linked backup file.

## Decisions

Each row is the chosen option and the alternatives that lost.

| # | Question | Chosen | Alternatives that lost |
|---|---|---|---|
| 1 | File format | JSON: `playgrounds-course` v1, 1-based, chapter and mission ranges | 0-based indexes; flat mission numbers (they shift when a chapter gets a mission) |
| 2 | Authoring | Hand-written JSON first, plus a builder tab last | JSON only, no builder (smaller, but the original request says a team "builds" courses) |
| 3 | Names and tiers | `shared/catalog-names.js` with chapter names for all ten programming quests and tier ranges for Shell, TypeScript, Script and Harbor; the builder writes a tier as a chapter range (frozen); Agent's paths are not offered | No names file (numbers only, no tier shortcut); tier ids in the file |
| 4 | Persistence | Loaded courses persist in `playgrounds-courses-v1`; at the limit the new course is refused with a message and nothing is dropped | Drop the oldest silently; URL only, so a refresh loses a file-loaded course |
| 5 | Progress | Derived from the quests' saves; earlier work counts | A separate per-course record ("done for this course" is exact, but it is new storage) |
| 6 | Resume position | Following a step may move the quest's saved chapter and mission, the same as clicking the chapter; `done` is untouched | Never move it (every quest would need a no-save jump) |
| 7 | Skipped content and order | Any step openable, an informational skip note, quick-fire locking unchanged | No note; hard order |
| 8 | Whole-quest steps | Resolved when viewed, so appended chapters join (matches "all of Script Quest") | Freeze to the counts at authoring time |
| 9 | Math tracks | Out of v1 | In, which needs chapter ids in the catalog and `#ch=` links |
| 10 | Link base | Derived from the page address, with warnings on `file:`, `localhost` and preview paths | A fixed `shimoncohen.github.io` address (wrong for forks) |
| 11 | Deep-link scope | Mission-level readers in all ten quests, three PRs | Ship the course page first and the readers later, with step links landing on the quest's start or resume point until then |
| 12 | Entry point | A "Team courses" `btn` after the Trophy Room button on the landing page, with the pinned list and a 390px check updated in the same PR | A plain text link elsewhere on the landing page (no pinned-list change); also a link on `programming/index.html` |
| 13 | Limits and caps | File 64 KB, 200 steps, title 80 characters, note 500 characters; 10 stored courses, the 11th refused; link payload 100,000 characters, decompressed output 64 KB; link-length warning at 2,000 characters (a starting value; the measured value replaces it, see [To be confirmed](#to-be-confirmed)) | Tighter (20 steps, 2 KB) or looser; no stored-course limit (browser storage is about 5 MB, so ten 64 KB courses fit easily) |
| 14 | A received course whose `id` is already stored | Ask first with the browser's confirm ("Replace the stored course?"); cancelling keeps the stored copy | Replace silently (smooth updates, but two unrelated hand-written courses with the same id overwrite each other); keep both under a new suffixed id |

Naming detail: a course file is named `<id>.course.json` and is accepted as any `.json`.

## Acceptance criteria

Checks are `npm run test:engine` (engine), `npm run test:browser` (browser), `npm run check` (bundle), and named manual looks. Later tickets cite these by number.

**The example course.** Every number below uses one fixture, an eight-step course (1-based). Mission counts come from `shared/catalog.js:9-15`:

| Step | Content | Missions |
|---|---|---|
| 1 | Shell chapters 1-8 | 8+7+7+7+7+7+9+7 = 59 |
| 2 | DS chapter 1, missions 1-4 | 4 |
| 3 | DS chapter 2, mission 2 | 1 |
| 4 | DS chapter 3, mission 1 | 1 |
| 5 | DS chapter 3, mission 3 | 1 |
| 6 | DS chapter 4, missions 1-2 | 2 |
| 7 | Script Quest, whole | 166 |
| 8 | TypeScript Quest, whole | 114 |

The total is 348 missions. Step 1 stands in for "first 2 tiers" in the engine fixture. The real tier range comes from the names file and is checked in criterion 18.

```json
{
  "format": "playgrounds-course",
  "version": 1,
  "id": "new-teammate",
  "title": "New teammate path",
  "steps": [
    { "quest": "shell-quest", "chapters": "1-8" },
    { "quest": "ds-quest", "chapters": "1", "missions": "1-4" },
    { "quest": "ds-quest", "chapters": "2", "missions": "2" },
    { "quest": "ds-quest", "chapters": "3", "missions": "1" },
    { "quest": "ds-quest", "chapters": "3", "missions": "3" },
    { "quest": "ds-quest", "chapters": "4", "missions": "1-2" },
    { "quest": "script-quest" },
    { "quest": "typescript-quest" }
  ]
}
```

1. The parser accepts the example course. Engine test.
2. The parser rejects, with a plain message each: text that is not JSON, a wrong `format`, a progress file, a `version` it does not know, wrong types, a course with no steps, and any input over a cap (title, note, step count, file size). Engine test.
3. A step `{quest:"ds-quest", chapters:"7"}` (DS has 6 chapters) is kept, marked "not available in this version", and left out of the total, which stays 348. So is a step with an unknown quest. Engine test.
4. The flat-number helper turns DS "1-4,7,10,12-14" into steps 2 to 6 of the example exactly. Engine test.
   - **Flat-number split rule.** A flat list of mission numbers becomes one step per unbroken run of missions inside one chapter. A run that crosses a chapter boundary splits at the boundary, and a gap in the numbers starts a new step.
   - DS mission counts are `[5,4,3,4,5,5]` (`shared/catalog.js:15`), so chapter 1 spans flat 1-5, chapter 2 spans 6-9, chapter 3 spans 10-12 and chapter 4 spans 13-16.
   - Worked over `1-4,7,10,12-14`:
     - Flat 1-4 is chapter 1, missions 1-4 (step 2).
     - Flat 7 is chapter 2, mission 2 (step 3).
     - Flat 10 is chapter 3, mission 1 (step 4).
     - Flat 12 is chapter 3, mission 3 (step 5).
     - Flat 13-14 is chapter 4, missions 1-2 (step 6).
   - Flat 11 is missing, which is why chapter 3 gives two steps. Flat 12-14 crosses a chapter boundary, which is why it becomes two steps.
5. Encode then decode returns the same course, for the compressed form and the plain fallback. Garbage and truncated input give a clear error, not a crash. A payload that would decompress past the output cap is aborted while reading, with a message. Engine test (Node 24 is expected to provide the stream classes, unconfirmed, see To be confirmed; `package.json:8` requires Node 24).
6. Progress, skip count and Continue target, worked from the catalog. Engine tests.
   - **Skip count** is the number of missions of the step's quest that come before its first mission and that no earlier step covers. Expected per step: 0, 0, 2, 4, 5, 5, 0, 0.
     - Step 3: chapter 1 mission 5 and chapter 2 mission 1 come first and are not covered, so 2.
     - Step 4 adds chapter 2 missions 3 and 4, so 4.
     - Step 5 adds chapter 3 mission 2, so 5.
     - Step 6 has the same five missions before it, so 5.
     - The count is the total skipped so far, not only the new ones.
   - **Empty saves:** 0 of 348; Continue points at step 1, Shell chapter 1 mission 1.
   - **Seeded saves:**
     - Shell has all 59 done keys `0.0` to `7.6`.
     - DS has `0.0`, `0.1`, `0.4`, `1.1` and `2.0`. Key `0.4` is chapter 1 mission 5, which is not in the course.
     - Script has `0-0`, `0-1` and a wrong-separator key `0.2`.
     - Result: 65 of 348 (59 + 4 + 2). Continue points at step 2, DS chapter 1 mission 3.
   - **Overlap:** a ninth step repeating step 2 leaves the total at 348 and done at 65; its skip count is 0.
   - **Not available:** the step from criterion 3 is skipped by Continue.
   - **All done:** with all 348 done, Continue returns none.
   - Progress never writes to storage.
7. Loading a course never changes any quest's save key. Browser test: snapshot all quest keys, load a file and a link, compare.
8. A course with markup in its title and note shows as text; no extra element exists. Zero page errors during every course-page test (the `errors` list from `open()`, `tests/smoke.mjs:42-43`). Browser test.
9. The course page loads a file through the file picker, opens a `#course=` link, keeps the course after reload, and removes it on request. Browser test.
10. The progress loader still rejects a course file, and the course loader rejects a progress file. Engine test next to `tests/tools/progress-pristine.test.mjs`.
11. The link base function warns on `file:`, `localhost` and `/pr-preview/` paths and returns a plain address otherwise. Engine test.
12. For each of the 10 quests, opening `<quest>/#at=2.1` on a fresh save shows that quest's own "Chapter 2 · Mission 1" and leaves `done` unchanged; a bad or out-of-range hash (`#at=99.1`, `#at=2.99`, `#at=0.1`) is ignored; existing `#fire` and `#guide` still work. Browser test per quest, named after the quest.
13. A deep link to a mission that needs earlier setup still sets it up, once, in all four quests that have a setup step: Shell (`setupChapter`, `landOn`), Script (`ensureNeeds`), TypeScript (`ensureNeeds`) and Harbor (`ensureNeeds` inside `renderAll`). Each case opens `#at=` on a fresh save at a mission whose setup is missing and checks the setup line appears once. Browser tests.
14. `npm run check` passes after every quest edit. `node --check` passes with the new files in the loop. A drift test checks `shared/catalog-names.js` against the real chapters through `tests/trophy/chapters.mjs`: one name per chapter for all ten quests, and tier ranges matching each chapter's `tier` field for the four tiered quests.
15. The back link and Trophy button appear on `courses/`. The landing page's `a.btn` list (`tests/smoke.mjs:104-108`) gains `courses/` after `trophy-room/`, and the landing page has no horizontal overflow at 390px. Browser tests.
16. With 10 courses stored, loading an 11th is refused with a message and the stored courses are unchanged. Loading a course whose `id` is stored asks first; cancelling keeps the stored copy. Browser tests.
17. Manual look: the course page and builder at desktop and 390px wide, with a screenshot of each state (empty, loaded, step skipped, step unavailable, link too long, `file:` warning, blocked storage).
18. **Builder test.** On the builder tab:
    - Add Shell "first 2 tiers": the step's chapter range equals the first two tiers' range in the names file.
    - Add DS by typing "1-4,7,10,12-14" in the across-the-quest field: the builder shows steps 2 to 6.
    - Add Script and TypeScript whole, and set a title.
    - Download the file: its steps equal the example's eight steps, with step 1's range from the names file.
    - Read the link from its read-only field. The test does not read the clipboard, so it needs no clipboard permission.
    - On the learner tab, load the file with the file input: the course appears.
    - Open the link in the same browser: the replace prompt appears (`open()` accepts dialogs, `tests/smoke.mjs:44`), and one course remains.
    - Both tabs, with the course loaded, have no horizontal overflow at 390px (the `overflow` helper).
    - Browser test.
19. **Performance rule.** A quest page (DS, with a seeded save) requests no URL containing `courses` or `catalog-names`, and the team courses work does not change `shared/catalog.js`. Browser test and review.

## Course file

A course file is JSON with `format: "playgrounds-course"` and `version: 1`. Numbering is 1-based, as the learner sees it ("Chapter 3", "Mission 2 of 4"). One function in `shared/courses.js` converts to the 0-based indexes that saves and the catalog use, and it is the only place that does. Steps are an ordered list. A step needs `quest` (the catalog key without `-v1`) and may carry `chapters` and `missions`:

- `{quest}` alone is the whole quest, resolved when viewed, so it grows when chapters are appended.
- `{quest, chapters: "1-8"}` is a chapter range, frozen as written.
- `{quest, chapters: "2", missions: "1-4,7"}` is a mission list inside one chapter. `missions` is allowed only with a single chapter.

Top-level fields: `id` (lowercase letters, digits and hyphens, 3 to 40 characters), `title` (required), `note` (optional), `steps`. A course needs at least one step: a file with an empty list is rejected with "A course needs at least one step." Unknown extra fields are ignored. Tiers and flat numbers are not in the file; the builder converts both into chapter steps when the author picks them. The caps are in Decision 13: file 64 KB, 200 steps, title 80 characters, note 500 characters, 10 stored courses.

Why pairs, not flat numbers: the repo only addresses a mission as quest, chapter, mission, and appended content never moves those (`AGENTS.md:43`).

Validation has two levels:
- **Structural** problems (wrong types, bad format or version, too long, bad id, a course with no steps) reject the whole file.
- **Semantic** problems (unknown quest, out-of-range chapter or mission) keep the step and mark it "not available in this version", and leave it out of the total. That covers a course made on a newer deploy. It is a message, not silence, because `Trophies.questStats` skips out-of-range keys silently (`shared/trophies.js:32`).

Versioning: `version` is an integer; the reader accepts 1 and says "made with a newer version" for anything higher. A received course whose `id` is already stored asks first (Decision 14).

## Link format

`<base>#course=z.<base64url>`, where the payload is the minified JSON compressed with native `deflate-raw`. The fallback is `j.<base64url of the JSON>` when the browser lacks the stream classes (feature-detect by constructing one in a try block). Base64url uses only `A-Za-z0-9-_`, so nothing in it is altered when pasted into chat. A `z.` link on a browser without decompression says "open this in a current browser, or use the file".

Size, from the catalog arrays (`shared/catalog.js:9-18`): 899 missions and 139 chapters across the 10 programming quests. A step costs about 50 to 60 characters of JSON. The worst case, one step per chapter, is under 9 KB of JSON and about 1,400 characters compressed (a hand estimate; see [To be confirmed](#to-be-confirmed)). The example course is a few hundred.

Limits: a link payload over 100,000 characters is refused before decoding, and the decompressed output is capped at 64 KB, with reading aborted once it passes the cap. A link-length warning appears at 2,000 characters, one shared `LINK_WARN` value used wherever a link is shown (the builder and the course page). The file is always offered.

Link base: derived from the page's own address (`origin + pathname`), because a fixed address is wrong for forks. The page shows a warning and promotes the file when it runs on `file:`, `localhost` or under `/pr-preview/`. A preview link dies when the PR closes (`tools/publish_site.sh:55`).

Privacy: the link and file carry the title, note and steps only. Never progress.

## Deep links

The Open link of a step is `<quest href>#at=<chapter>.<mission>` (1-based), pointing at the first unfinished unit of the step, or its first unit when all are done. `file:` pages get `index.html` appended, as `shared/nav.js:28` does. The course page never touches quest code or saves.

Each quest's boot code gets a reader of a few lines:
1. Match `^#at=(\d+)\.(\d+)$`.
2. Check the numbers against the quest's own chapter array.
3. Open that mission through the quest's own state, after its save has loaded and before the first render of the chapter.
4. Drop the hash with `history.replaceState` inside a try block, so a refresh keeps the learner's place.

An invalid hash is ignored. The reader runs beside the existing tab-hash lines and cannot match them. Every quest uses its own setup path, so the catch-up setup runs, once. The reader moves the saved resume position (chapter and mission), like clicking the chapter in the rail; `done` is untouched (Decision 6).

Three PRs, one concern each:
- **Group A: DS, Python, Net, Rust, Agent, C++.** Each is expected to have a `gotoMission(ci,mi)` or `goMission(ci,mi,…)`. DS is verified: `gotoMission` sets `S.ch` and `S.mi` and saves (`programming/ds-quest/app.js:218`). The entry points and boot order of the other five are to be confirmed before the readers are written.
- **Group B: Script and TypeScript.** Their current mission is `S.cur[S.chap]`, which `curIdx()` reads (`programming/script-quest/app.js:245`, `programming/typescript-quest/app.js:218`). The reader sets `S.cur[c-1] = j-1` and then calls `setChapter(c-1)` once, replacing the boot's `setChapter(S.chap)` call (`script-quest/app.js:594`, `typescript-quest/app.js:597`).
  - In Script, `setChapter` saves, renders and runs the setup for the current mission (`:445-466`).
  - In TypeScript, `setChapter` (`:472-494`) reaches the setup through `bootCompiler` (`:342-343`).
  - Calling `goMission(j)` as well would run the setup twice (`script-quest/app.js:277`, `typescript-quest/app.js:241`).
- **Group C: Shell and Harbor.** Each mission click sets `S.mi`, then lands and renders (`programming/shell-quest/app.js:97`, `programming/harbor-quest/ui.js:173`). `goChapter(i)` computes the first open mission (`shell-quest/app.js:63`, `harbor-quest/ui.js:111`).
  - The change is an optional second argument `goChapter(i, mi)`: when given, `S.mi = mi` replaces the first-open-mission computation. The reader calls `goChapter(c-1, m-1)`.
  - It runs before Harbor's boot `renderAll` (`programming/harbor-quest/app.js:12`), where Harbor's landed-key guard (`ui.js:101`) keeps the setup to one run.
  - In Shell it replaces the boot `landOn` (`:167`) for that load.

The quest groups differ only in which function the reader calls. Inline readers (not a shared file loaded by quests) avoid touching ten `index.html` files and the harness `FILES` lists that must match script order (`AGENTS.md:66,74-76`). The cost is a few repeated lines, which is how the quests already handle tab hashes (Shell `:168`, Harbor `app.js:13`, TypeScript `:598`).

## Storage

One new key `playgrounds-courses-v1` with `{v:1, courses:[…]}`, re-validated on every read (storage is as untrusted as a file).

- **At the limit** (Decision 13), the 11th distinct course is refused with "You have 10 courses. Remove one to add this." and nothing is dropped.
- **Same id:** a course whose `id` is stored asks before replacing (Decision 14).
- **Not in quest backups:** the course page loads no `progress.js`, so the pristine rule (`shared/progress.js:43-50`) and the per-quest export do not cover it. This reads `AGENTS.md:82` as tying that rule to a quest's `window.PROGRESS`. The page says plainly that courses live in this browser, so keep the file.
- **Blocked or full storage** degrades to "this session only" with a message, as `shared/progress.js:21` already does for blocked storage.
- **Unknown `v`:** a reader seeing an unknown `v` neither reads nor overwrites the key and tells the user.

## Progress

Derived, nothing recorded per course. For each step the module lists its units (0-based chapter and mission pairs), reads each quest's save through `Trophies.readSave`, and counts units whose done key (`<chapter><sep><mission>`) is true. Overlapping steps count each unit once. Work done before joining counts, because it is the learner's real progress.

`Trophies.doneUnits(q, save)` is new. A small refactor in `shared/trophies.js` extracts the done-key parser of `questStats` into this exported function, so there is one parser. `questStats` keeps its behavior; the existing trophy tests guard it.

Not-available steps are out of the total. Harbor's rule that a save without `v:1`, `d` and `k` counts as empty is inherited from `readSave` (`shared/trophies.js:13`).

**Skip note:** a step with a skip count above 0 gets the line "N earlier missions of this quest are not in this course. Later missions may use words those teach." The count is defined in criterion 6. It is informational only; the teach-before-use rule (`AGENTS.md:52`) cannot be enforced for an arbitrary course. Nothing is locked, and quick-fire keeps its own existing gating.

**Continue target:** the first step that is available and has an unfinished unit, and inside it the first unfinished unit.

## Course page and builder

A new top-level folder `courses/` (`index.html`, `app.js`, `style.css`), copied in shape from `trophy-room/index.html` (header `header.top`, `landing.css`, `nav.css`, `settings.css`, `settings.js`, `catalog.js`, `catalog-names.js`, `trophies.js`, `courses.js`, `app.js`, `nav.js` last). It is not bundled for claude.ai (`tools/build.py:43` bundles only `*-quest` folders and `math`). Two tabs:

- **My courses (learner).** The list of stored courses, with a "Load a course file" button (`<input type=file>`) and a message when a `#course=` link was just added. Opening a course shows the title and note, an overall progress bar, and each step with its label, done of total, a skip note when it applies, and an Open link. A Continue button points at the Continue target. Each course has "Download file" and "Copy link" so a learner can forward it.
- **Build a course (author).** Pick a quest, then one of:
  - the whole quest;
  - a tier (tiered quests only);
  - a chapter range, shown with chapter names;
  - one chapter with mission checkboxes;
  - mission numbers counted across the quest ("1-4,7,10"), which the builder turns into chapter steps and shows before adding.

  Reorder with up and down buttons (no drag-drop; the repo has none). Remove a step. Set title and note. A draft needs at least one step before Download and Copy link are enabled; until then the builder says to add a step first. Download the file. "Copy link" fills a read-only field and also tries the clipboard. The id is made from the title plus a short random suffix.

**Entry point:** a `btn` link "Team courses" (`courses/`) after the Trophy Room button in the landing header (`index.html:20`). The same PR updates the pinned `a.btn` list (`tests/smoke.mjs:104-108`) and adds a 390px overflow check for the landing page. It is not a card, because the card test pins the card set (`tests/smoke.mjs:77-81`). It is not in quest headers, because they must stay on one row from 1280px (`tests/smoke.mjs:2806-2824`).

## Names file

`shared/catalog-names.js` (new), loaded only by `courses/`:
- **Chapter names** for every chapter of all ten programming quests (139 names), so the builder shows names for every quest.
- **Tier ranges** (tier id, label, first and last chapter) only for Shell, TypeScript, Script and Harbor. Harbor has one tier. Agent Quest's paths are parallel, not ordered (`programming/agent-quest/content/tiers.js:7-10`), so they are not offered as tiers.
- It is not part of `shared/catalog.js`, because `shared/nav.js:54` fetches `catalog.js` on every quest page that shows the Trophy button, and no quest page needs names. A drift test (criterion 14) keeps it in step with the real chapters.

## Safety of untrusted data

- The parser is DOM-free and strict, with the caps in Decision 13.
- Every course string reaches the page through `textContent` or `createElement`, never `innerHTML`. No Content-Security-Policy is known to exist (to be confirmed), so this is the defence.
- Links to quests are built from the catalog `href` and integers only; a course never supplies a URL.
- The course page's only write is its own key. A test compares every quest key before and after loading.
- Decoding is bounded: refuse a payload over the link cap before decoding, and stop reading the decompressed stream once it passes the output cap.

## Observability

The site is static with no backend, and a grep of `index.html`, `shared/` and `trophy-room/` for `gtag`, `analytics`, `plausible` and `sentry` found no analytics code. This design adds none, so there are no dashboards, alerts or BI insights. The signals are what the user sees and what CI catches:

- **Visible messages,** each with its own text and a test:
  - parse errors (not JSON, wrong format, a progress file, newer version, no steps, over a cap);
  - "not available in this version" on a step;
  - "this link needs a current browser";
  - "storage blocked or full: this session only";
  - "link too long, send the file";
  - "this link works only on this computer" (`file:`, `localhost`, preview);
  - "you have 10 courses";
  - "replace the stored course?".
- **Zero page errors** in every course-page and deep-link browser test, through the `errors` list `open()` already collects (`tests/smoke.mjs:42-43`).
- **Usage counts** would need a decision about third-party scripts (`AGENTS.md:40`); not proposed.

## Performance

- **Pass rule (criterion 19):** a quest page requests no new file, and `shared/catalog.js` is unchanged. The only bytes added to quest pages are the few-line reader in each `app.js` and one regex alternation in `nav.js`.
- **Baseline:** the Trophy Room reads the saves of 14 quests on each render (`shared/trophies.js:15-22`). Some saves are large: Shell's holds a file system (`programming/shell-quest/engine/fs.js:47`), and Script's holds `files`.
- **New:** the course page reads only the quests the open course uses (at most 10 programming saves), once per render. Progress is a set lookup per unit (at most 899). `catalog-names.js` (139 names, an estimated 4 to 5 KB) loads only on the course page.
- **Decompression:** bounded by the link cap and the output cap (criterion 5), so a crafted link cannot hang the tab.
- **Informational, not gated:** time to first render of the course page with the example course, against the Trophy Room, both with the same seeded saves (`tests/smoke.mjs:122`). It is reported in the PR.

## Data and rollback

- One new key, `playgrounds-courses-v1`, with `{v:1, courses:[…]}`. No existing key changes and no quest save changes, so there is no migration.
- **Data-loss risk:** clearing site data erases the courses; the file is the backup, and the page says so. Courses never join a quest's backup file.
- **Rollback:** delete the key (each course has a Remove button; the whole key can be removed in browser tools). Removing the feature leaves one unused key, which is harmless. The key name is never renamed.
- **A future version:** a reader seeing an unknown `v` neither reads nor overwrites the key and tells the user.
- **Different origins:** an old preview or `file:` copy of the site reads the same storage key under a different origin, so a course loaded there does not appear on the live site. Documented, not solved.

## UI

- **Screens:**
  - My courses: list, load file, added-from-link message.
  - One course: title, note, overall bar, Continue, steps, Download, Copy link, Remove.
  - Build a course: steps, add-step form, reorder, preview, share.
  - Landing page: a "Team courses" button after the Trophy Room button.
- **States** (screenshots in criterion 17): empty list; loaded course; a skipping step; a not-available step; a finished step; a finished course; storage blocked; too many courses; replace prompt; link too long; `file:` or preview warning; a parse error.
- **Behaviours:** steps open in the same tab; all course text is plain text; keyboard-operable buttons. Desktop and 390px (`AGENTS.md:90`), checked by criteria 15, 17 and 18.
- **The landing button:** the Trophy Room button (`index.html:20`) has static text "Trophy Room" that is replaced at runtime by the learner's level (`shared/cards.js:22`, `shared/trophies.js:95`). The new "Team courses" button goes after it, whatever label it shows. A third button in the landing header could wrap at narrow widths; the 390px overflow check catches it, and the fallback is Decision 12's plain text link.

## API contract

There is no HTTP API. The contracts are the file, the link and the deep-link hash, and each is new:

- **Course file v1** and **course link v1** (`#course=z.` or `j.`): any change older readers cannot read bumps `version`, and readers refuse a higher version with a message. Unknown fields are ignored, so adding an optional field is not breaking.
- **`#at=<chapter>.<mission>`**, 1-based. A quest without the reader ignores it.
- **Existing clients:** the progress file format, `parseFile` (`shared/progress.js:65-72`), the tab hashes (`#fire`, `#guide`, `#quickfire`) and `#ch=` on math tracks are unchanged. No breaking change.

## Repo touch points

| File | Change | Why |
|---|---|---|
| `docs/superpowers/specs/2026-12-01-team-courses-design.md` (new) | This spec. Merges first (`AGENTS.md:99`). | Ignored by CI (`tools/ci-plan.mjs:18`). |
| `shared/courses.js` (new, DOM-free) | Parse, validate, encode, decode, units, progress, skip count, Continue target, link-base guard, flat-number helper. | Covered by the `shared/*.js` part of the `node --check` loop. |
| `shared/trophies.js` | Export `doneUnits`. | One done-key parser. |
| `shared/catalog-names.js` (new) | Chapter names for all ten programming quests; tier ranges for Shell, TypeScript, Script, Harbor. | Loaded only by `courses/`; drift test (criterion 14). |
| `shared/nav.js:25` | Add `courses/` to the path regex. | Back link and Trophy button. Quest pages inline `nav.js`, so run `npm run check`. |
| `courses/*` (new) | Page, app, style. | `*/app.js` is already in the `node --check` loop. |
| `index.html:20` | A `btn` link after the Trophy Room button. | Entry point. |
| `tests/courses/*.test.mjs` (new) | Engine tests. | Need the `test:engine` list and the `ci-plan` edit. |
| `tests/smoke.mjs` | Every course browser test: course page tests named `courses …`; deep-link tests named after each quest; `courses/` in the pinned `a.btn` list (`:104-108`); a landing 390px overflow check; `courses/` in the Settings panel test's page list (`:2787`). | One place. Already in `test:browser` (`package.json:14`) and scoped by name prefix (`tools/ci-plan.mjs:44-47`). `courses/` is not added to `PAGES` (`:243`), whose checks target quests. |
| `package.json:13` | Add `tests/courses/*.test.mjs` to `test:engine`. `test:browser` is unchanged. | A folder is not run until listed. |
| `.github/workflows/ci.yml:38` and `AGENTS.md:17` | Add `tests/courses/*.mjs` to the `node --check` loop. | A separate, flagged PR (`AGENTS.md:86`). |
| `tools/ci-plan.mjs:16` | Add `courses` to `SECTIONS`. | Otherwise PR-scoped jobs drop `tests/courses/` and do not skip `courses …` smoke tests on quest PRs (the folder must exist, `:58-62`). Add a case to `tests/tools/ci-plan.test.mjs`. A separate, flagged PR. |
| `tools/publish_site.sh:8,16` | Add `courses` to `site`, only if the folder exists. | A missing folder makes `cp -r` fail under `set -e` (`:9,47,52`). A separate, flagged PR. |
| `.github/workflows/pr-preview.yml` | Add `courses/**` to the `paths` filter after `trophy-room/**`. | A PR that changes only `courses/` otherwise gets no preview. A separate, flagged CI change. |
| Ten quest `app.js` files, and `harbor-quest/ui.js` | The `#at=` readers; the optional argument on Shell's and Harbor's `goChapter`. | Groups A, B, C. |
| `README.md` repo map | One line. | The repo map is updated when a folder is added. |

This table lists the design's files, and it is not exhaustive. Each later ticket lists its own files, which include the repo map and syntax loop in `AGENTS.md` and the CI jobs that run the names drift test.

Commits are Conventional Commits with a scope from the allowed list in `commitlint.config.mjs:4-8`: `script`, `python`, `cpp`, `shell`, `harbor`, `ds`, `net`, `agent`, `math`, `rust`, `typescript`, `landing`, `shared`, `progress`, `engine`, `content`, `release`, `trophy`, `tests`, `ci`, `deps`, `docs`, `tools`, `skills`. Each later change uses one of them and names its own.

## Rules this design follows

From the repo's hard rules (`AGENTS.md:40-53`), by name:

- **Rule 1, no dependency:** native `CompressionStream` only; no `lz-string`.
- **Rule 2, must bundle:** the only bundled edits are the quest readers and the `nav.js` regex; `npm run check` gates each PR. The names file is not loaded by quests.
- **Rule 3, no fixtures touched.**
- **Rule 4, saved progress keeps working:** a new key, no rename, no renumbering; `done` is never written by a course.
- **Rule 5, own action only:** the readers use each quest's own setup path, once.
- **Rule 6, DOM-free:** `shared/courses.js` has no DOM code.
- **Rule 7, stay in scope:** one concern per PR.
- **Rule 8, match the surrounding code:** the quest readers match the compact style around them.
- **Rule 12, teach before use:** covered by the skip note only; the author owns the sequence.

## Alternatives

| Option | Gives | Lost because |
|---|---|---|
| **Chosen:** new `courses/` page, derived progress, hash link, per-quest `#at=` readers | A page for load, view and build; a stable address; a progress view that always agrees with the quests | Needs the plumbing edits above and ten small quest edits |
| **Zero quest edits: the course page writes the quest's resume position into its save, then opens the quest** | No change to any quest; the quest's boot already runs its setup | The page would have to know ten save shapes (Script's `chap` and `cur`, Harbor's `v`, `d`, `k` rule at `shared/trophies.js:13`, Shell's file-system state). One shape change silently breaks courses, it breaks the "never writes a quest key" contract, and a partial write could damage a learner's save |
| **Course section in the Trophy Room** | Fewest edits: `trophy-room/` is already published, matched by `nav.js`, and in the test lists | The Trophy Room is a read-only view with no storage, and its spec puts sharing out of scope (`docs/superpowers/specs/2026-11-06-trophy-room-design.md:24`). It would take file loading, a store and a builder (more than one concern), and any change in `tests/trophy/` runs all of CI (`tools/ci-plan.mjs:26`) |
| **A course strip inside every quest** | Learner never leaves the quest | Ten quest UIs and ten bundles change for one feature; no home for authoring |
| **A card on the landing page or `programming/index.html`** | Discoverable | A course is not a section or a quest; the card tests pin the card sets (`tests/smoke.mjs:77-81`) |
| **Flat mission numbers in the file** | Matches the original request's wording | Silently shifts when a chapter gets a new mission (the append-only rule); the builder converts flat numbers instead |
| **Query string `?course=` instead of hash** | None | A change reloads the page; repo precedent is the hash (`math/track.js:176-185`) |
| **Shared `shared/deeplink.js` loaded by every quest** | One parser | Ten `index.html` edits and four harness script lists to keep in step; the reader is a few lines |
| **Custom compact text link, no compression** | Synchronous, works everywhere | A second format to maintain next to the file; deflate gives the same size without it, and the plain `j.` form is the fallback |
| **Link to a hosted file (gist or raw URL)** | Short links | Needs a network fetch from untrusted URLs; no backend exists; no CSP is known |
| **Per-course progress record** | "Done for this course" is exact | A new store that joins the pristine rule, the export format and the Trophy Room's no-storage line; derived progress honestly shows what the learner has done |
| **Persist nothing (URL only)** | Zero storage | A file-loaded course vanishes on reload; the original request says "a file to load" |
| **Tier id in the file** | "First 2 tiers" stays live | Tier tables are private to five quests and Agent's are parallel paths; a tier id would need each quest's content on the course page |
| **Names and tiers inside `catalog.js`** | One catalog file | Adds data to a file `shared/nav.js:54` fetches on every quest page, for data only the builder uses |
| **Course browser tests in their own `tests/courses/*.browser.mjs`** | Tests next to the engine tests | A new file must be added to `test:browser` and must copy the `open`, `overflow` and seeding helpers that live in `tests/smoke.mjs:36-72,122` |

## Follow-ups left out

Each is a possible later ticket, not part of this design:
- **Back to course** inside a quest. The learner uses the browser's Back button; the course link opens in the same tab.
- **Next step** button at a quest's end.
- **Editing a stored course** in the builder. Rebuild it or edit the JSON.
- **Math tracks** (Decision 9).
- Step notes, deadlines, ordering locks, hiding quick-fire.
- Sync across browsers, accounts, teams or any server.
- Per-course progress records.
- claude.ai artifact bundles for the course page.

## Delivery order

A suggested order, one concern per PR:
1. **Foundation:** this spec; `shared/courses.js` with `doneUnits` and its engine tests.
2. **Learner page:** `courses/`, the landing button and its test edits, the `nav.js` regex, the course-page smoke tests.
3. **Deep links:** groups A, B and C, each with its quest-named smoke tests. They depend only on the hash grammar in this spec, so they can run alongside the learner page.
4. **Builder:** `shared/catalog-names.js` with the drift test, then the builder tab, its smoke test (criterion 18) and the share guards.

The tooling edits (CI test picker, syntax loop, publish list, preview path filter) are separate, flagged PRs. The publish edit copies `courses` only when the folder is present, so it works before the folder exists.

## To be confirmed

None of these is a fact yet, and none has a decision attached. Each is settled by a lookup or a test.

- **Deep-link readers of five quests.** The entry points and boot order of the Python, C++, Net, Agent and Rust readers: read each `app.js`, so each reader runs after the save loads and before the first chapter render. Until then the jump functions named for those quests are to be confirmed before the readers are written.
- **Chapter name and tier fields.** Whether they exist uniformly across the 10 quests (they decide whether the drift test works as designed), and Shell's first-two-tier range, via a script over `tests/trophy/chapters.mjs`. This fixes the names file's content and the expected range in criterion 18.
- **Encoded link sizes and chat-tool survival.** Encoded sizes (JSON, deflate plus base64url) for the example course and the worst case, and link survival in the team's real chat tool at 500, 1,500 and 3,000 characters. The measured value replaces the 2,000-character `LINK_WARN` starting value in Decision 13.
- **Render time**, informational only: the course page with the example course against the Trophy Room, with the same seeded saves. No pass limit is set; the pass rule is criterion 19.
- **`file:` behaviour.** Whether pages under different folders share `localStorage` in Chromium and Firefox, and whether `history.replaceState` works there. Manual browser test.
- **claude.ai artifact behaviour.** Whether a file picker and external links work there, only to confirm that the course page stays out of scope. The user owns this check.
- **Platform facts taken from search snippets, all unconfirmed:**
  - Browser URL limits (Chrome about 2 MB, Safari about 80,000 characters, Firefox about 1 MB by default); no separate limit for the fragment was found.
  - `CompressionStream` with `deflate-raw` since Chrome and Edge 103, Firefox 113, Safari 16.4. Neither the compress side nor Node 24's support is confirmed; criterion 5 would catch it, and the plain `j.` form is the fallback.
  - Chat tools: Teams shortens long links, Discord previews drop the fragment, some apps encode `#` as `%23`.
  - claude.ai artifacts block `localStorage` (third-party guides only).
  - No Content-Security-Policy in three pages (a grep, not re-run). The `textContent` rule does not depend on it.
