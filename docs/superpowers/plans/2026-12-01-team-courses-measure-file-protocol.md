# Team courses: measured `file://` behavior

**TLDR**
- In Playwright's Chromium 158.0.8127.18, two pages opened from disk in different repo folders share `localStorage`, and a quest save written on one is readable on the other.
- `history.replaceState` with a changed hash works on a `file://` page, and so does dropping the hash again.
- Firefox is not measured; its cells stay pending until a person runs the steps below.
- Two runs of the script printed the same answers.

Contents: results, raw output, Firefox steps.

## Results

Browser: Playwright Chromium 158.0.8127.18, not an installed Chrome. The answers describe this build only.

| Question | Chromium | Firefox |
| --- | --- | --- |
| Do pages from two repo folders share `localStorage`? | yes (trophy room to Data Structures: yes, Data Structures to trophy room: yes) | pending: a person must run it in Firefox |
| Is a quest save written on one page readable on the other? | yes (equals seed: yes, still equals seed: yes) | pending: a person must run it in Firefox |
| Does `history.replaceState` with a changed hash work? | yes (set `#at=2.1`: no error, hash `#at=2.1`; dropped: no error, hash empty; after reload the hash is still `#at=2.1`) | pending: a person must run it in Firefox |

The pages' `location.origin` was `file://` in Chromium.

## Method

- Command: `node tests/courses/measure-file.mjs`. It opens `trophy-room/index.html` and `programming/ds-quest/index.html` as `file://` pages in a fresh Chromium context per probe, with no server and no saved profile.
- Probe 2 first waits for the Data Structures page's own boot save to land, because that save arrives shortly after load and would overwrite an earlier seed. It then writes the seed `{"done":{"0.0":true,"0.1":true,"2.0":true}}`, reads it on the trophy room page through `Trophies.readSave` and `Trophies.questStats` (3 missions done), and reads it once more on the Data Structures page to show nothing overwrote it.
- Probe 3 sets the hash with `replaceState`, drops it the way the course page will, then reloads.

## Raw output

```
Browser: Chromium 158.0.8127.18
Origin of trophy-room page: file://
Origin of ds-quest page: file://
trophy -> ds: write ok, read "from-trophy"
ds -> trophy: write ok, read "from-ds"
boot save landed
raw string read on trophy-room page: {"done":{"0.0":true,"0.1":true,"2.0":true}}
done keys: 0.0, 0.1, 2.0; missionsDone: 3
equals seed: yes
still equals seed (re-read on ds page): yes
replaceState to #at=2.1: threw no; hash "#at=2.1"; href <repo>/programming/ds-quest/index.html#at=2.1
replaceState dropping the hash: threw no; hash ""; href <repo>/programming/ds-quest/index.html
hash seen after reload with #at=2.1 set: "#at=2.1"

| Question | Chromium |
| --- | --- |
| Pages from two folders share localStorage | yes (trophy to ds: yes, ds to trophy: yes) |
| Quest save written on one page is readable on the other | yes (equals seed: yes, still equals seed: yes) |
| history.replaceState with a changed hash works | yes (set: hash #at=2.1, dropped: hash "", after reload: "#at=2.1") |
```

## Firefox steps (manual)

Open the Trophy Room `index.html` and the Data Structures `index.html` from disk (File, Open File) in one Firefox window, as two tabs. Open the devtools console on each as needed.

1. **Shared storage.** In the trophy room tab run `localStorage.setItem('probe-a','from-trophy')`. In the Data Structures tab run `localStorage.getItem('probe-a')`; note whether it returns the value. Repeat in the other direction with `probe-b`. If any call throws, note the error name.
2. **Quest save across pages.** Reload the Data Structures tab and wait a few seconds until `localStorage.getItem('ds-quest-v1')` is not `null`; that is the page's boot save, and a seed written earlier would be overwritten. Then run `localStorage.setItem('ds-quest-v1', '{"done":{"0.0":true,"0.1":true,"2.0":true}}')`. Reload the trophy room tab and run `Trophies.questStats(Catalog.QUESTS.find(q => q.key === 'ds-quest-v1'), Trophies.readSave(localStorage, Catalog.QUESTS.find(q => q.key === 'ds-quest-v1')))`; the answer is yes when `missionsDone` is 3. Back in the Data Structures tab, read the key again and note whether it still equals the seed.
3. **`replaceState`.** In the Data Structures tab run `history.replaceState(null, '', location.pathname + location.search + '#at=2.1')` and note whether it threw and what `location.hash` shows. Run `history.replaceState(null, '', location.pathname + location.search)` and note the hash again. Set `#at=2.1` once more, reload, and note the hash after the reload.

Write each answer into the Firefox column above, replacing `pending: a person must run it in Firefox`. Nothing waits on it.
