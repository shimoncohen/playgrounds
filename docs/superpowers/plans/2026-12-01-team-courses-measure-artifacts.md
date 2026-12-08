# Team courses: claude.ai artifact check

**TLDR**
- Question: does a claude.ai artifact show an `<input type=file>` and open external links?
- The course page stays outside the claude.ai artifact bundle either way; this only records what an artifact can do.
- Nothing downstream waits on the answer.

Contents: question, steps, how to record, result.

## Question

Does a claude.ai artifact show a working `<input type=file>` and open external links?

## Steps for the repo owner

1. In claude.ai, ask for a small artifact with a "Choose file" input, one external `https` link and one link with `target="_blank"`.
2. Open the artifact and click the input. Check that a file picker appears.
3. Pick a small JSON file. Check that the page can read its name.
4. Click each link. Note whether it opens, opens in a new tab, or is blocked.
5. Optional: the spec says claude.ai artifacts block `localStorage`, but only third-party guides say so. Write and read one `localStorage` value in the artifact and note whether it throws.

## How to record the answer

Replace the result line below with one line per finding, for example `Result: picker yes, name readable yes, https link opens in new tab, target=_blank blocked, localStorage throws`.

Result: pending, owner: the repo owner
