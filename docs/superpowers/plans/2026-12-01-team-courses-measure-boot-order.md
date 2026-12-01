# Team courses: boot order and jump entry of five quests

Measurement only. Every line number below was read from the files at the current branch head. Nothing here changes a quest. The `#at=` reader is written by the deep-link groups.

**Verdict in one line.** All five quests can take the reader at the natural point: after the save loads, before the boot line that renders the first chapter. The insertion point is the line just above that boot line in each file. In every quest, set the position fields directly instead of calling the jump function at boot (reasons per quest below).

| Quest | Reader goes before | Fields to set | Verdict |
|---|---|---|---|
| Python | `programming/python-quest/app.js:682` | `S.free=null`, `S.ch`, `S.mi`, `S.tab='quest'` | can run |
| C++ | `programming/cpp-quest/app.js:1344` | `S.inSandbox=false`, `S.ch`, `S.mi` | can run |
| Net | `programming/net-quest/app.js:237` | `S.ch`, `S.mi`, `S.tab='quest'` | can run |
| Agent | `programming/agent-quest/app.js:299` | `S.ch`, `S.mi`, `S.tab='quest'` | can run |
| Rust | `programming/rust-quest/app.js:187` | `S.ch`, `S.mi`, `S.tab='quest'` | can run |

In all five files the boot line is the last statement before the closing of the file's wrapper function, so no `const` or `let` is declared below the insertion line. In Python, `:682` is the last statement before the closing `})();` at `:683`; the `resize` listener at `:681` sits above it.

## Python Quest

- **Jump function.** `gotoMission(ci,mi)` at `programming/python-quest/app.js:611`. It clears `S.free`, sets `S.ch` and `S.mi`, calls `save()`, calls `loadMission()`, and scrolls the mission card into view when `innerWidth<820`.
- **Save loads.** `:457` (`S=Object.assign(fresh(),o)`). `fresh()` at `:455`. `save()` at `:458` is debounced 200 ms. Only `S.ch` is range-checked after the load (`:459`); `S.mi` is not.
- **First render at boot.** `:682`: `renderXP();loadMission();showTab(...)`. `loadMission` (`:612-614`) calls `renderChapters`, `renderMission` and `renderEditor`. Boot never calls `gotoMission`.
- **Where the reader runs.** Immediately above `:682` (after the resize listener at `:681`). Set `S.free=null`, `S.ch=ci`, `S.mi=mi`, `S.tab='quest'`, then let `:682` render once. Do not call `gotoMission` there: it would run `loadMission` twice and, below 820 px wide, start a smooth scroll before the page has laid out (`:611`).
- **Bounds.** `curMission()` at `:464` reads `CH[S.ch].missions[S.mi]`, so an out-of-range chapter throws; the reader must check `ci`. A `mi` past the last mission gives `null`, which `loadMission` shows as "Chapter complete" (`:613`), so clamping is a choice, not a need.
- **Out-of-order setup.** None needed. The editor text is `S.code[k]` if the player has saved code for that mission, otherwise `m.starter` (`:612`), keyed by `mkey()` at `:463`. No earlier mission's state is carried in.
- **Traps.**
  - A saved free-play session shows its own code and hides the mission: `loadMission` uses `S.free.code` when `S.free` is set (`:612`), and `mkey()` returns `'free'` (`:463`). The reader must clear `S.free`.
  - The boot's `showTab` keeps a saved `fire` or `guide` tab (`:682`). A saved Quick-fire or Guide tab hides the mission the reader opened, so the reader must set `S.tab='quest'`. `showTab` (`:623`) stores the tab in `S` and saves, so the jump persists too.
  - Python boots through `loadMission()` and never through `gotoMission` (`:682`). A reader that only relies on `gotoMission` being called at boot does nothing.
  - There is no hash handling in the file today (no `location.hash` match in `programming/python-quest/app.js`).

## C++ Quest

- **Jump function.** `goMission(ci,mi,sequential)` at `programming/cpp-quest/app.js:1216-1223`. It runs `stop()`, sets `S.inSandbox=false`, `S.ch`, `S.mi`, resets the hint, answer and win flags, sets the editor code, calls `save()`, clears the console with a "Mission:" line, then `renderChapters`, `renderMission`, `buttons`. It copies the editor code forward only when `sequential` is true and the mission has `keep` (`:1217`).
- **Save loads.** `:996` (`S=Object.assign(fresh(),o)`), then `:997` resets `S.ch` and `S.mi` to valid values if the saved ones are out of range. `fresh()` at `:994` has `inSandbox`, `sandbox` and `codes`. `save()` at `:998` writes at once.
- **First render at boot.** `:1344` `renderXP();renderChapters();renderGuide();fireStats();`, then `:1345` sets the editor code, `:1346` `renderMission();renderMem(null);buttons();`, `:1347` writes the welcome line using `curM().title`. Boot never calls `goMission`.
- **Where the reader runs.** Immediately above `:1344` (after the comment at `:1343`). Set `S.inSandbox=false`, `S.ch=ci`, `S.mi=mi`. Then `:1344` draws the right chapter and `:1345` picks `S.codes[mkey(S.ch,S.mi)]` or the mission's `start`.
- **Bounds.** `:1345` and `:1347` call `curM().start` and `curM().title` with no null check, and `goMission` does the same at `:1219-1221`. The reader must give a `mi` that exists in `CH[ci].missions`; there is no finish page to land on, unlike Net, Agent and Rust.
- **Out-of-order setup.** None beyond the code choice. A mission with `keep` gets the previous editor text only through `sequential=true` (`:1217`); a jump starts from `S.codes[k]` or `m.start` (`:1220`, `:1345`).
- **Traps.**
  - Boot renders without `goMission`. If the reader runs after `:1344`, `renderChapters()` has already drawn the old chapter. If it calls `goMission(ci,mi,false)` after `:1346`, the chapter renders twice and the console already holds the welcome line from `:1347`.
  - A saved sandbox session: `:1345` sets the sandbox code when `S.inSandbox` is true, and `:1347` prints the sandbox line. The reader must clear `S.inSandbox` before `:1345`.
  - No tab is saved: `switchTab` (`:1338`) does not touch `S`, so the page always boots on the default tab and the reader needs no tab fix.
  - The whole file is one wrapper that closes at `:1349`. `tests/trophy/chapters.mjs:30` cuts the DOM-free head off at the text `(()=>{\nconst KEY=`, so the reader must be added inside the wrapper and must not move that text.

## Net Quest

- **Jump function.** `gotoMission(ci,mi,focusCmd)` at `programming/net-quest/app.js:173-179`. It returns when `CH[ci]` is missing, sets `S.ch` and a clamped `S.mi` (up to the mission count, which is the finish page), saves, then runs `renderChapters`, `renderMission`, `startSession`, an optional scroll and an optional focus.
- **Save loads.** `:33` (`S=load(raw)`); `load()` at `:20-31` validates every field on its own, including `ch`, `mi` (up to and including the mission count, `:27`) and `tab` (`:28`). `save()` at `:36` is debounced.
- **First render at boot.** `:237`: `setView('term');renderXP();renderChapters();renderMission();startSession();showTab(S.tab);`. The comment at `:236` says boot reads the save and never writes it.
- **Where the reader runs.** Immediately above `:237`, after `:236`. Set `S.ch=ci`, `S.mi=mi`, `S.tab='quest'`. Do not call `save()`: that keeps the "never writes" boot, and `showTab(S.tab)` without its `user` flag does not save either (`:186`).
- **Bounds.** `curMission()` (`:40`) throws for a `ci` outside `CH`. A `mi` equal to the mission count is the finish page and is safe: `sessionMission()` (`:55`) falls back to the last mission.
- **Out-of-order setup.** None. `startSession` (`:56-58`) builds a fresh network from the mission itself, so no earlier mission has to run first. Typed answers are stored per mission key (`:29`).
- **Traps.** A saved `fire` or `guide` tab hides the quest pane: `showTab(S.tab)` at `:237` honours it, and `TABS` is checked at `:28`. The reader must set `S.tab='quest'`. There is no free-play or sandbox state in the save.

## Agent Quest

- **Jump function.** `gotoMission(ci,mi)` at `programming/agent-quest/app.js:181-185`. It returns when `CH[ci]` is missing, sets `S.ch` and a clamped `S.mi`, saves, runs `renderChapters`, `renderMission`, `startSession`, then `setPane('mission',true)`.
- **Save loads.** `:16` (`S=state.load(raw)`). `:21` rewrites the stored value at load when it is absent or differs from `state.serialize(S)`, so boot already writes to storage before any reader runs. `save()` at `:19` is debounced 200 ms.
- **First render at boot.** `:299`: `setPane('mission');renderXP();renderChapters();renderMission();startSession();showTab(S.tab);renderFooter();`. `setPane('mission')` comes first and has no scroll flag; the jump uses `setPane('mission',true)` (`:184`), which scrolls the pane to the top (`:120`).
- **Where the reader runs.** Immediately above `:299`, after `renderFooter` is declared (`:291`). Set `S.ch=ci`, `S.mi=mi`, `S.tab='quest'`. `setPane('mission')` at the start of `:299` already selects the mission pane, so the scroll from the jump is not needed.
- **Bounds.** `curMission()` (`:24`) throws for a `ci` outside `CH`. A `mi` past the last mission gives the finish page: `sessionMission()` (`:25`) falls back to the last mission.
- **Out-of-order setup.** None. `startSession` loads the editor from the mission itself (`:50-52`).
- **Traps.**
  - A saved tab other than `quest` hides the mission: `showTab(S.tab)` at `:299` honours it (`TABS` check at `:194`). Set `S.tab='quest'`.
  - Chapters carry a `tier` that drives the rail (`Tiers.renderRail`, `:128`) and the mission XP lookup (`xpOf`, `:10`). I found no lock on a tier in `shared/tiers.js` or `programming/agent-quest/content/tiers.js` (no match for "lock" in either), so a jump into any tier is not refused by those files.
  - The rail scrolls to the current chapter (`revealCurrent`, `:138-143`) and again on every size change (`:135`), so a reader chapter in a later tier is brought into view by itself.

## Rust Quest

- **Jump function.** `gotoMission(ci,mi,focusCode)` at `programming/rust-quest/app.js:125-131`. It returns when `CH[ci]` is missing, sets `S.ch` and a clamped `S.mi` (`:127`), saves, then runs `renderChapters`, `renderMission`, `startSession`, an optional scroll and an optional focus.
- **Save loads.** `:13` (`S=state.load(raw,CH)`). `:18` calls `write()` straight after, so boot writes the save (different from Net, whose boot does not). `save()` at `:16` is debounced 200 ms.
- **First render at boot.** `:187`: `renderXP();renderChapters();renderMission();startSession();showTab(S.tab);`. The banner code at `:185-186` sits just above it.
- **Where the reader runs.** Immediately above `:187`, after `:186`. Set `S.ch=ci`, `S.mi=mi`, `S.tab='quest'`.
- **Bounds.** `sessionIndex()` (`:23`) clamps `S.mi` to the last mission, so the finish page shows the last mission's code. `CH[S.ch]` throws for a `ci` outside `CH`, so the reader must check `ci`.
- **Out-of-order setup.** None. `loadCode` (`:36-38`) uses the saved code for the chapter and clamped mission index (`codeKey`, `:25`) or the mission's `starter`, and `startSession` (`:41-46`) clears the previous run's output.
- **Traps.** A saved tab other than `quest` hides the mission (`showTab(S.tab)`, `:187`; the `TABS` check is at `:136`). Set `S.tab='quest'`. There is no free-play or sandbox state in the save.

## Notes for the wave 3 and 4 coders

1. In all five files, set the fields and let the existing boot line render once. Calling the jump function at boot gives a double render in Python (`:611-614` then `:682`), a double render plus a duplicate console line in C++ (`:1222`, `:1346-1347`), and an unneeded scroll in Agent (`:184`).
2. Net, Agent and Rust accept `mi` up to the mission count (the finish page); Python accepts it too (`:613`); C++ does not (`:1345`).
3. Each reader must check `ci` against `CH.length` itself, because `curMission()` or `CH[S.ch]` throws first in Python (`:464`), Net (`:40`), Agent (`:24`) and Rust (`:23-24`), and `curM()` fails in C++ (`:1345`).
4. Line numbers move when a reader is added to a file, so the later coders should re-find the boot line by its text.
