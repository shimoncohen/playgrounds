# Team courses: measured link sizes

**TLDR**
- The spec's hand estimate for the worst-case link was about 1,400 characters; the measured worst case (one step per chapter, 139 steps, maximum title and note) is 1,384 characters as a `z.` link.
- Every `z.` link measured fits under the 2,000-character `LINK_WARN`: 283 (example), 728 (worst case), 1,384 (worst case with maximum text).
- The plain `j.` form does not fit for the 139-step courses (7,607 and 8,356 characters), so compression is needed for big courses.
- Whether a chat tool keeps a long link whole is not measured yet; `LINK_WARN` stays 2,000 until a person fills the manual result below.

Contents: results table, method, raw output, chat tool survival (manual).

## Results

Link base: `https://shimoncohen.github.io/playgrounds/courses/#course=`, 58 characters of overhead. A fork on another host changes only that overhead.

| Course | JSON bytes | `deflate-raw` bytes | `z.` payload (with prefix) | `j.` payload (with prefix) | Full `z.` link | Full `j.` link |
| --- | --- | --- | --- | --- | --- | --- |
| Example (8 steps) | 455 | 167 | 225 | 609 | 283 | 667 |
| Worst case (139 steps) | 5660 | 501 | 670 | 7549 | 728 | 7607 |
| Worst case, maximum text | 6222 | 993 | 1326 | 8298 | 1384 | 8356 |

Payload lengths without the `z.` or `j.` prefix are 2 characters shorter; the raw output lists both.

- **Worst case:** one `{quest, chapters: "<n>"}` step for each of the 139 programming chapters, title `Worst case: one step per chapter`, no note.
- **Worst case, maximum text:** the same 139 steps with an 80-character title and a 500-character note (Decision 13 limits), made of letters, digits and spaces. This is the largest course with plain ASCII text and one step per chapter. It is not the largest valid course: Decision 13 caps characters, not bytes, so multibyte text or text that JSON escapes (`"`, `\`, control characters) makes a longer link. The 200-step cap is not reached, and a 200-step course with varied missions could be slightly larger.

## Method

- Command: `node tests/courses/measure-sizes.mjs`. It exits 0 only when its own checks hold: 10 programming quests, 139 chapters, 899 missions, an example total of 348 missions, title and note lengths of 80 and 500, and a decode round trip for every `z.` and `j.` payload.
- Compression is `zlib.deflateRawSync` at the default level. Node's own `CompressionStream('deflate-raw')` gave the same byte length for the example (167 vs 167). A browser's compressor is not checked.
- Fixed seed `20261201` for the generated title, note and sample links, so a rerun prints the same numbers.
- The script also prints three sample links of exactly 500, 1,500 and 3,000 characters. They are random strings for the chat test, not loadable courses. The 3,000-character one is longer than every valid link measured here, so it only tests whether a chat tool cuts long links. The script prints them after the line `--- sample links (not copied into the doc) ---`; run it to get them.

## Raw output

Everything the script prints before the sample links:

```
Link base: https://shimoncohen.github.io/playgrounds/courses/#course= (58 characters of overhead)
Seed: 20261201
Catalog: 10 quests, 139 chapters, 899 missions; example total 348

## Example (8 steps)
JSON bytes: 455
deflate-raw bytes: 167
z. payload length: 225 with prefix, 223 without
j. payload length: 609 with prefix, 607 without
full z. link length: 283 (fits 2000: yes)
full j. link length: 667 (fits 2000: yes)

## Worst case (139 steps)
JSON bytes: 5660
deflate-raw bytes: 501
z. payload length: 670 with prefix, 668 without
j. payload length: 7549 with prefix, 7547 without
full z. link length: 728 (fits 2000: yes)
full j. link length: 7607 (fits 2000: no)

## Worst case, maximum text
JSON bytes: 6222
deflate-raw bytes: 993
z. payload length: 1326 with prefix, 1324 without
j. payload length: 8298 with prefix, 8296 without
full z. link length: 1384 (fits 2000: yes)
full j. link length: 8356 (fits 2000: no)

CompressionStream cross-check (example): 167 bytes vs zlib 167 bytes, equal: yes
```

## Chat tool survival (manual)

Question: does the team's chat tool keep a long link whole?

Steps:
1. Run `node tests/courses/measure-sizes.mjs`.
2. Copy each of the three sample links (500, 1,500 and 3,000 characters).
3. Paste each into the team's real chat tool and send it.
4. Check that the whole link is intact and that the `#...` part is unchanged, after sending and after clicking it.
5. Note the tool name and the longest length that survived whole.

Result: pending: a person must run it

To record it, replace the line above with `Result: <tool>, longest link that survived: <n> characters`.

`Courses.LINK_WARN` stays 2,000 until that line is filled. The course-page group sets the constant from the result.
