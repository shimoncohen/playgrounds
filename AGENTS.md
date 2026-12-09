# AGENTS.md

Rules of the repo for coding agents (Claude Code, Codex, Copilot, ...) and for humans. Read this first; [CONTRIBUTING.md](CONTRIBUTING.md) has the PR workflow, [docs/tiers-guideline.md](docs/tiers-guideline.md) has the mission-authoring detail, [docs/story-guideline.md](docs/story-guideline.md) the story every playground follows.

## What this is

Playgrounds: static, no-build, in-browser learning quests in two sections. Programming (`programming/index.html` hub, one folder per quest: `programming/script-quest/`, `programming/typescript-quest/`, `programming/python-quest/`, `programming/cpp-quest/`, `programming/shell-quest/`, `programming/harbor-quest/`, `programming/ds-quest/`, `programming/net-quest/`, `programming/agent-quest/`, `programming/rust-quest/`, `programming/postgis-quest/`) and Math (`math/`: a hub plus one page per track, `arithmetic/`, `algebra/`, `geometry/`, `trigonometry/`, sharing `track.js`) plus a landing page (`index.html`, one card per section) and `shared/` code. Shell Quest is the reference implementation (a DOM-free engine in `programming/shell-quest/engine/`, course content in `programming/shell-quest/content/`); Network, Agent, Rust, Harbor and PostGIS Quest follow the same split.

## Commands

```
npm ci && npx playwright install chromium   # once
npm run check          # every quest folder and math/ bundle for claude.ai artifacts
npm run test:engine    # Node-only engine + content tests (fast, run often)
npm run test:browser   # Playwright smoke + golden tests (about 3 minutes)
npm test               # both
( shopt -s nullglob; for f in */app.js programming/*/app.js programming/python-quest/*.js programming/cpp-quest/*.js math/*.js math/scene/*.js math/input/*.js math/*/app.js math/*/content.js programming/ds-quest/*.js programming/shell-quest/*.js programming/shell-quest/engine/*.js programming/shell-quest/content/*.js shared/*.js tests/*.mjs tests/shell/*.mjs tests/ds/*.mjs programming/net-quest/*.js programming/net-quest/engine/*.js programming/net-quest/content/*.js tests/net/*.mjs tests/python/*.mjs tests/script/*.mjs tests/cpp/*.mjs tests/harbor/*.mjs programming/rust-quest/*.js programming/rust-quest/engine/*.js programming/rust-quest/content/*.js tests/rust/*.mjs tests/math/*.mjs tests/fixtures/*.js programming/agent-quest/*.js programming/agent-quest/engine/*.js programming/agent-quest/content/*.js tests/agent/*.mjs tests/trophy/*.mjs programming/script-quest/*.js programming/script-quest/content/*.js programming/typescript-quest/*.js programming/typescript-quest/content/*.js tests/typescript/*.mjs programming/harbor-quest/*.js programming/harbor-quest/engine/*.js programming/harbor-quest/content/*.js programming/postgis-quest/*.js programming/postgis-quest/engine/*.js programming/postgis-quest/content/*.js tests/postgis/*.mjs; do node --check "$f" || exit 1; done )
```

CI runs the tests for the parts a PR changes (`tools/ci-plan.mjs`) and all of them on `main`. A PR is not ready until they all pass locally.

### Rust Quest: verify against a real rustc

Any corpus, mission or engine-result change needs a fresh run of `tests/rust/verify-rustc.mjs`. It checks the corpus, every mission program and every field-guide example against rustc, and writes `tests/fixtures/rust/verified.json` and `programming/rust-quest/content/verified.js` only on 0 mismatches. Pick one route; its check command fails when the tool is missing.

```
# local rustc (install from https://rustup.rs); edition 2024 must work
rustc --version && node tests/rust/verify-rustc.mjs

# docker (install from https://docs.docker.com/engine/install/); the digest-pinned image is the default
sh tests/rust/docker-run.sh --version && RUSTC_RUNNER="sh tests/rust/docker-run.sh" RQ_TMP=$HOME/rq-verify-tmp RQ_JOBS=4 node tests/rust/verify-rustc.mjs
```

- `RQ_JOBS` is how many programs run at once (default 1).
- `RQ_TMP` is where the temporary program directories go. Snap-packaged docker cannot see the host `/tmp`, so point it at a directory under `$HOME` (create it first) and delete its contents afterwards.
- `RUST_IMAGE` overrides the pinned image and must be a `@sha256:` digest. The digest used is recorded in `verified.json`.

### PostGIS Quest: verify against a real PostGIS

Any engine, world or mission change needs a run of `tests/postgis/verify-postgis.mjs`. It loads the world into a throwaway PostGIS server and runs every mission answer, wrong query, field-guide example and one-literal query in `tests/postgis/engine.test.mjs`, plus its own edge-case probes, there and in the engine, and exits 1 on any mismatch. It writes nothing. Queries the engine refuses on purpose (`this practice database ...`) are listed as limits and do not fail the run.

```
# docker (install from https://docs.docker.com/engine/install/); the digest-pinned image (PostgreSQL 17, PostGIS 3.5) is the default
sh tests/postgis/docker-run.sh --version && node tests/postgis/verify-postgis.mjs
```

- `PQ_JOBS` is how many queries run at once (default 4).
- `POSTGIS_IMAGE` overrides the pinned image and must be a `@sha256:` digest.
- Rows compare in order only under `ORDER BY`, geometries by their coordinates within `1e-9`, cluster columns by their groups, errors by their first line; the header of the script lists every rule.

## Hard rules

1. **No build step, no framework, no new runtime dependency (dev tooling such as commitlint is fine; the libraries vendored under `math/vendor/` by `tools/vendor-math.sh` are the one approved exception).** Plain browser scripts. Pages must work opened from disk and served by GitHub Pages. Fonts and `acorn`/`typescript` come from CDNs; do not add more without an issue. `typescript` is also a pinned devDependency, used by tests only (`tests/typescript/`); the pages still load it from the CDN.
2. **Must bundle.** `tools/build.py` inlines local `style.css`/`app.js`/`shared/*` into one body-only file. Local assets must be referenced as `<script src="...">` / `<link rel="stylesheet" href="...">` with relative paths, and an inlined file must not contain `</script` or `</style`.
3. **Never regenerate fixtures to make a test pass.** `tests/fixtures/` (golden transcript, corpus 1 and 2) record what old content did. If one fails, your code is wrong. A deliberate change to old behaviour is its own reviewed decision; see the "differential guards" part of the guideline.
4. **Saved progress must keep working.** Never rename a `localStorage` key (`<name>-quest-v1`), never renumber missions that shipped (state is keyed `'<chapter>.<mission>'`); append to the end of a chapter. See guideline section 4.
5. **Every mission is solvable and its check is honest.** Each mission has a reference `answer` that passes its own `check` (the solvability test enforces it). Write checks on outcomes where you can, and try to break your own check with a wrong answer and a lazy answer.
   **Own action only.** A mission check passes only on the learner's own action in this mission: the command just typed (or the file just saved). It may read the sandbox only to confirm that action worked, and never counts things built up across missions. If a mission needs something an earlier one made, it says so, and the game creates what is missing when the learner jumps there out of order. Each quest has a test that enforces it: `tests/<quest>/own-action.test.mjs`, or for Script Quest the own-input case in `tests/smoke.mjs`, and for TypeScript Quest `tests/typescript/own-action.test.mjs` (and `tests/typescript/node-chapters.test.mjs` for the terminal chapters 15 to 18).
6. **Engine stays DOM-free.** Anything under `programming/shell-quest/engine/`, `programming/harbor-quest/engine/` or `programming/harbor-quest/content/` must run in Node. DOM code lives in `ui.js`, `editor.js`, `app.js`.
7. **Stay in scope.** One concern per PR. No drive-by reformatting, renames or dependency bumps.
8. **Match the surrounding code**: naming, comment density, idiom. Some files are deliberately compact; do not reformat them.
9. **Explain the whole, then the parts.** A mission card says what the *whole line* does first, then how each part (command, option, argument, operator) contributes: use the `how` steps list and chip meanings (`docs/tiers-guideline.md` section 3). Never explain only the pieces.
10. **Code in prose.** Commands, options, file names, variables and functions in learner text are `<code>` (backticks where the page escapes the field), never plain words. `tests/shell/codestyle.test.mjs` enforces the checkable part; see `docs/tiers-guideline.md` section 6a.
11. **Tone.** Learner-facing text is friendly, concrete and a little playful. It is never condescending, and it never assumes prior knowledge the quest has not taught yet.
12. **Teach before use.** Every term a mission, question, hint, guide or quick-fire entry relies on was taught by an earlier mission on the default path, or is defined in place before first use. Order the course as a dependency chain (`docs/tiers-guideline.md` section 6).
13. **Every playground follows its story.** Each playground is one treasure hunt, outlined in its `story.js` (world, places, cast, final treasure); every chapter has a `story` line (its leg of the hunt) and its missions use the world's names and values. The story never replaces the explanation and never uses a term before it is taught. The chapter `story` line is shown to learners on every mission as "The trail" strip (`shared/trail.js`, `Trail.html(ch.story)`), so write it to stand alone; a global Story setting hides it. `tests/trophy/catalog.test.mjs` enforces the outline, the chapter lines and that each page loads the trail files; see `docs/story-guideline.md`.

## Skills

In `.claude/skills/`: `add-mission`, `new-playground`, `pre-pr-check` (before a PR), `review-mission` (adversarial content review), `playtest` (play it in a browser), `mission-voice` (learner-facing tone), `quest-story` (a playground's treasure-hunt story), `triage-issue`. Use them when the task matches.

## Where things go

| You want to... | Touch |
|---|---|
| Add or fix a Shell Quest mission | `programming/shell-quest/content/tier-*.js` (+ tests); use the `add-mission` skill |
| Add a Shell Quest command or shell feature | `programming/shell-quest/engine/cmds-*.js` / `interp.js` (+ `tests/shell/`) |
| Add or fix a Script Quest mission, quick-fire question or guide entry | `programming/script-quest/content/` (chapter files, `quickfire.js`, `guide.js`); its tier setup (ranks, mission XP, rail) is `tiers.js` on top of `shared/tiers.js`; its UI is `app.js`; the JS realm, virtual event loop, virtual Node, terminal interpreter and TS checker are `shared/jsrealm.js`, `shared/scheduler.js`, `shared/nodeenv.js`, `shared/terminal.js` and `shared/tscheck.js` (DOM-free, loaded before `app.js`); tests in `tests/script/` |
| Add or fix a TypeScript Quest mission, quick-fire question or guide entry | `programming/typescript-quest/content/` (chapter files, `quickfire.js`, `guide.js`); tier setup is `tiers.js` on top of `shared/tiers.js`; its UI is `app.js` (a trimmed copy of Script's console and project panel; `project.js` runs a project through the checker and the virtual Node); `shared/tscheck.js` holds the compiler loader, the hand-written lib (`TS_LIB`) and the project checker (`checkProject`, with `{node:true}` adding the typings in `shared/nodetypes.js`); `shared/nodetest.js` is the virtual `node:test` and `assert`, and `shared/terminal.js` is the terminal interpreter (`Terminal.create(deps)`, with `ts: true` it adds `.ts`, `tsc`, `node file.ts` and `node --test`); the console has a terminal mode behind a chapter's `terminal` flag (chapters 15 to 18 set it); tests in `tests/typescript/` (keep `tests/typescript/harness.mjs` in step with the page's script order) |
| Change another quest's course (Python, C++) | that quest's `app.js` (`CH`, `QF`/`QT`, `GUIDE` arrays) and `engine.js` (the interpreter, DOM-free; Data Structures Quest runs it too); every mission carries `how` steps |
| Change Harbor Quest | `programming/harbor-quest/engine/` (Docker, Kubernetes, shell, world; DOM-free), `programming/harbor-quest/content/` (`tiers.js`, `tier-*.js` chapters, `quickfire.js`, `guide.js`; DOM-free), `ui.js` + `app.js` (UI) + `tests/harbor/` (a new tier is a `content/tier-*.js` file plus a `tiers.js` entry, in `index.html` script order) |
| Add a mission that needs several commands, run in order | `steps` on the mission (guideline section 3); Shell: engine in `programming/shell-quest/engine/exec.js`, list in `ui.js`; Harbor: `checkMission` and `stepList` in `programming/harbor-quest/ui.js`; Network: `c.inOrder` in `programming/net-quest/content/model.js` |
| Change "The trail" strip | `shared/trail.js` + `shared/trail.css` (affects every playground; keep it bundle-safe), `Trail.html(ch.story)` in each playground's mission render, the trail tests in `tests/smoke.mjs` and `tests/trophy/catalog.test.mjs` |
| Add or change a learner setting (Theme, Story) | `shared/settings.js` + `shared/settings.css`, loaded by every page; keep each setting's `localStorage` key, and keep every header on one row from 1280px (`tests/smoke.mjs` checks it) |
| Change how mission cards render | `shared/how.js` + `shared/how.css` (affects every quest; keep it bundle-safe) |
| Change Data Structures Quest | `programming/ds-quest/content.js` (missions, `QF`, `GUIDE`), `scenes.js` (scene models, DOM-free), `draw.js` (renderers), `visual.js` (the step 1 model), `practice.js` (the step 2 contract, runners and `PENDING`; practice also runs on the Python, C++ and Rust Quest engines: `programming/python-quest/engine.js`, `programming/cpp-quest/engine.js`, `programming/rust-quest/engine/`), `engine.js` (runner for the script step, DOM-free), `app.js` (UI) + `tests/ds/`; the practice-data contract is `docs/tiers-guideline.md` section 3d, and gaps are tracked in `PENDING` and issues #309, #310 and #311 |
| Change Agent Quest (chapters 1 to 23) | `programming/agent-quest/engine/` (simulator: files, prompt grammar, context, policy; DOM-free), `programming/agent-quest/content/` (`tiers.js`, `state.js`, `model.js`, `facts.js`, `scenarios.js`, `scenarios-personal.js`, `scenarios-tune.js`, `ch-*.js` chapters, `extras.js` for `RANKS`/`QF`/`GUIDE`; DOM-free), `programming/agent-quest/ui.js` + `editor.js` + `meter.js` + `app.js` (UI) + `tests/agent/` (keep `tests/agent/harness.mjs` `FILES` in `programming/agent-quest/index.html` script order) |
| Change Network Quest (chapters 1 to 7) | `programming/net-quest/engine/` (simulator, shell, commands; DOM-free), `programming/net-quest/content/` (`model.js`, `ch-*.js` chapters, `extras.js` for `RANKS`/`QF`/`GUIDE`; DOM-free), `programming/net-quest/ui.js` + `inspector.js` + `app.js` (UI) + `tests/net/` (keep `tests/net/harness.mjs` `FILES` in `programming/net-quest/index.html` script order) |
| Change Rust Quest (chapters 1 to 13) | `programming/rust-quest/engine/` (lexer, parser, checker, interpreter; DOM-free), `programming/rust-quest/content/` (`model.js`, `state.js`, `ch-*.js`, `extras.js`; `verified.js` is written only by `tests/rust/verify-rustc.mjs`), `programming/rust-quest/story.js` + `ui.js` + `editor.js` + `memview.js` (memory view and loan gutter) + `app.js` (UI) + `tests/rust/` (keep `tests/rust/harness.mjs` `FILES` in `programming/rust-quest/index.html` script order; any corpus, mission or engine-result change needs a fresh `verify-rustc.mjs` run) |
| Change PostGIS Quest (chapters 1 to 7) | `programming/postgis-quest/engine/` (SQL parser, geometry, predicates, clustering, executor; DOM-free), `programming/postgis-quest/content/` (`world.js` the island's tables, `model.js` the check context, `ch-*.js` chapters, `extras.js` for `RANKS`/`QF`/`GUIDE`; DOM-free), `programming/postgis-quest/ui.js` + `app.js` (UI) + `tests/postgis/` (keep `tests/postgis/harness.mjs` `FILES` in `programming/postgis-quest/index.html` script order; checks compare against the mission's reference result, and cluster checks compare groups, never cluster numbers) |
| Change the Math hub or its prerequisite graph | `math/graph.js` (DOM-free; chapter ids and order must match each track's `content.js`), `math/app.js` + `style.css` (hub), `tests/math/` (the landing Math card's `data-subject` and the catalog's math keys must match the graph tracks) |
| Change a Math track's course | `math/<track>/content.js` (DOM-free: chapters, missions with `answer`/`wrong`/`lazy`, quick-fire templates, guide; a 2D scene may carry a `story: { title, live, draw }` picture that shows when Story is On and reuses the scene's params and checks and keeps the plain picture's axes, arrows and points in place; chapter ids and order match `graph.js`), `math/track.js` + `track.css` (the shared track page) + `tests/math/content.test.mjs` |
| Add a Math track | `math/<track>/` (`index.html`, `app.js`, `content.js`, copied from `geometry/` with its own `PROGRESS` key `math-<track>-v1`), the track and its chapters in `math/graph.js`, the landing card text in `index.html`, its entry in `shared/catalog.js` and its loader in `tests/trophy/chapters.mjs` (`tests/math/graph.test.mjs` checks the landing Math card's `data-subject` and the catalog's math keys against the graph tracks), `TRACKS` in `tests/math/content.test.mjs`, `PAGES` and the hub tests in `tests/smoke.mjs`, the README repo map |
| Upgrade a Math vendored library | pins in `tools/vendor-math.sh`, rerun it, commit `math/vendor/` (never edit those files by hand) |
| Add a whole playground | new `programming/<name>-quest/`, its card in `programming/index.html`, its entry in `shared/catalog.js` (key, `lang`, name, subject, href, done-key separator, missions per chapter) and its loader in `tests/trophy/chapters.mjs` (the landing Programming card reads the catalog), `NAMES` in `tests/smoke.mjs`; the key and its `lang` also go in `EXPECTED` in `tests/ds/catalog.test.mjs`, which pins the set of catalog keys and each `lang`; a non-null `lang` needs a runner in `practice.js` `RUNNERS`, and a `PENDING` row cannot stand in for a missing one (`checkPendingRow` rejects a `lang` that is not a runner language); use the `new-playground` skill |
| Add or change a field a quest saves (learner text, files, history) | the `pristine` rule in `shared/progress.js` (a field it misses is overwritten by the linked backup without asking): a new text map goes in `TEXT_MAPS`, any other field in `defaults` of that page's `window.PROGRESS`; `tests/tools/progress-pristine.test.mjs` |
| Write or change a playground's story | `<playground folder>/story.js` (DOM-free outline), the `story` line, `intro` and `badge` of each chapter, `STORY_PENDING` in `tests/trophy/catalog.test.mjs`; use the `quest-story` skill and `docs/story-guideline.md` |
| Change the Trophy Room | `shared/trophies.js` (DOM-free; level, achievements), `trophy-room/` (page), `shared/catalog.js` (playgrounds and their counts) + `tests/trophy/` and the trophy room tests in `tests/smoke.mjs` |
| Change progress saving | `shared/progress.js` (affects every quest; add a smoke test) |
| Change CI / deploy | `.github/workflows/`, `tools/` (separate PR, flag it) |

## Before you open a PR

Use the `pre-pr-check` skill, or by hand: run the commands above, re-read your own diff adversarially ("what would make CI reject this?"), and fill in the PR template. For UI changes, look at the page in a browser (or Playwright screenshot) at desktop and 390px wide, and say what you saw.

## Agent etiquette

- Branch from `main`; one branch per issue. Do not push to `main` or to someone else's branch.
- Stack a branch on another open PR only when your work needs code that is not on `main` yet. Open the PR against that base branch, write "Depends on #N" in its body, and retarget or rebase onto `main` once the base merges. Never merge a stacked PR before its base.
- **Conventional Commits** for commit messages and the PR title (`type(scope): subject`, see CONTRIBUTING.md; enforced by commitlint locally and in CI). Never bump the version or edit `CHANGELOG.md`; releases are cut by maintainers. Add no tool attribution: no AI `Co-Authored-By` trailer and no "Generated with" line in commits, PRs, comments or workflow output.
- Do not weaken, skip or delete a test to get green. If a test is wrong, say so in the PR and explain.
- Unsure or the issue is ambiguous? Ask on the issue before building; a question is cheaper than a rewrite.
- Plans and specs for larger work go in `docs/superpowers/` (specs, plans) and merge before the code that implements them.
