# Team courses: chapter names and tiers of the ten programming quests

Source: the output of `node tests/courses/measure-names.mjs` (exit 0), run on this branch. The script reads the chapters through `tests/trophy/chapters.mjs` and the counts through `shared/catalog.js`. It writes nothing, so a rerun gives the same output.

## Findings

- **Every tier is one contiguous run of chapters.** All 15 tiers in the five tiered quests report `contiguous true`, so a tier can be written as a chapter range for all of them. This holds today only: `shared/tiers.js:12` selects chapters by `c.tier===id` and never requires a run, and Script Quest's "Beyond the browser" chapter file tags its chapters `beginner` (`programming/script-quest/content/ch-beyond-the-browser.js:6`). The script shows they sit at chapters 11-12, inside the beginner run.
- **Shell's first two tiers are chapters 1-11, as the ticket guessed.** The script's line:
  `SHELL_FIRST_TWO_TIERS: beginner+intermediate chapters 1-11, contiguous true, equals 1-11: true`.
  The declared order in `programming/shell-quest/content/tiers.js:5-8` is beginner, intermediate, advanced, expert, and it matches the order the tiers first appear among the chapters (`SHELL_ORDER_MATCHES_DECLARED: true`). The tier builder uses the declared order.
- **Counts match.** 139 chapters in total; each quest's count equals its entry in `shared/catalog.js`. `tests/trophy/catalog.test.mjs:19-24` already fails when the chapter or mission counts drift from the catalog; the script repeats the check only because ticket #379 asks for it.
- **Unnamed chapters: none.** Every quest's chapters use the `name` field.
- **Quests with no `tier` field:** Python, C++, Data Structures, Net, Rust (5 quests, 9 + 9 + 6 + 7 + 13 = 44 chapters).
- **Agent Quest does carry a `tier` field**, on all 23 chapters: `core` 1-7, `dev` 8-15, `personal` 16-20, `tune` 21-23. The design offers no tiers for Agent because its paths are parallel (`programming/agent-quest/content/tiers.js:1-2` calls them paths). So the names file can hold a `tier` on Agent chapters, but the course designs should not treat them as a beginner-to-expert order. A drift test in the names group must not assume only four quests carry a `tier`: five do (Script, TypeScript, Shell, Harbor and Agent).

## Tiers

Label is the `name` in each quest's tier list: `programming/script-quest/tiers.js:5`, `programming/typescript-quest/tiers.js:5`, `programming/shell-quest/content/tiers.js:5-8`, `programming/harbor-quest/content/tiers.js:3`, `programming/agent-quest/content/tiers.js:7-10`. Chapter numbers are 1-based; the other columns are the script's output.

| quest | tier id | label | first chapter | last chapter | chapters | contiguous |
|---|---|---|---|---|---|---|
| script-quest-v1 | beginner | Beginner | 1 | 12 | 12 | true |
| script-quest-v1 | intermediate | Intermediate | 13 | 23 | 11 | true |
| typescript-quest-v1 | beginner | Beginner | 1 | 5 | 5 | true |
| typescript-quest-v1 | intermediate | Intermediate | 6 | 10 | 5 | true |
| typescript-quest-v1 | advanced | Advanced | 11 | 14 | 4 | true |
| typescript-quest-v1 | node | TypeScript with Node | 15 | 18 | 4 | true |
| shell-quest-v1 | beginner | Beginner | 1 | 7 | 7 | true |
| shell-quest-v1 | intermediate | Intermediate | 8 | 11 | 4 | true |
| shell-quest-v1 | advanced | Advanced | 12 | 15 | 4 | true |
| shell-quest-v1 | expert | Expert | 16 | 19 | 4 | true |
| harbor-quest-v1 | beginner | Beginner | 1 | 12 | 12 | true |
| agent-quest-v1 | core | Core | 1 | 7 | 7 | true |
| agent-quest-v1 | dev | Dev | 8 | 15 | 8 | true |
| agent-quest-v1 | personal | Personal | 16 | 20 | 5 | true |
| agent-quest-v1 | tune | Tune | 21 | 23 | 3 | true |

Harbor has one tier, covering the whole quest, so a range split gains nothing there.

## Chapter names (139 rows)

Rows are the script's output, joined into one table; `-` means the chapter has no `tier`. The name field is `name` in all ten quests.

| quest | chapter | name | tier |
|---|---|---|---|
| script-quest-v1 | 1 | Say hello | beginner |
| script-quest-v1 | 2 | Named boxes | beginner |
| script-quest-v1 | 3 | True or false | beginner |
| script-quest-v1 | 4 | Decisions | beginner |
| script-quest-v1 | 5 | Loops | beginner |
| script-quest-v1 | 6 | Lists | beginner |
| script-quest-v1 | 7 | Functions | beginner |
| script-quest-v1 | 8 | Objects | beginner |
| script-quest-v1 | 9 | Array superpowers | beginner |
| script-quest-v1 | 10 | Time travel | beginner |
| script-quest-v1 | 11 | TypeScript | beginner |
| script-quest-v1 | 12 | Node.js | beginner |
| script-quest-v1 | 13 | Scope and closures | intermediate |
| script-quest-v1 | 14 | Destructuring and spread | intermediate |
| script-quest-v1 | 15 | Classes | intermediate |
| script-quest-v1 | 16 | Errors and try/catch | intermediate |
| script-quest-v1 | 17 | Modules | intermediate |
| script-quest-v1 | 18 | Map and Set | intermediate |
| script-quest-v1 | 19 | JSON | intermediate |
| script-quest-v1 | 20 | The event loop | intermediate |
| script-quest-v1 | 21 | Async fs and path | intermediate |
| script-quest-v1 | 22 | Events | intermediate |
| script-quest-v1 | 23 | A small HTTP server | intermediate |
| typescript-quest-v1 | 1 | Types and inference | beginner |
| typescript-quest-v1 | 2 | Unions and narrowing | beginner |
| typescript-quest-v1 | 3 | Aliases and interfaces | beginner |
| typescript-quest-v1 | 4 | Typed functions | beginner |
| typescript-quest-v1 | 5 | Arrays and tuples | beginner |
| typescript-quest-v1 | 6 | Generics | intermediate |
| typescript-quest-v1 | 7 | Classes and access modifiers | intermediate |
| typescript-quest-v1 | 8 | Literal types and enums | intermediate |
| typescript-quest-v1 | 9 | Utility types | intermediate |
| typescript-quest-v1 | 10 | Modules | intermediate |
| typescript-quest-v1 | 11 | keyof and indexed access | advanced |
| typescript-quest-v1 | 12 | Mapped types | advanced |
| typescript-quest-v1 | 13 | Conditional types | advanced |
| typescript-quest-v1 | 14 | Template literal types | advanced |
| typescript-quest-v1 | 15 | `tsconfig` and strict mode | node |
| typescript-quest-v1 | 16 | Typing `fs` and `http` | node |
| typescript-quest-v1 | 17 | `node:test` | node |
| typescript-quest-v1 | 18 | Final project: a typed CLI | node |
| python-quest-v1 | 1 | First words | - |
| python-quest-v1 | 2 | Variables | - |
| python-quest-v1 | 3 | Math & text | - |
| python-quest-v1 | 4 | Decisions | - |
| python-quest-v1 | 5 | Lists | - |
| python-quest-v1 | 6 | Loops | - |
| python-quest-v1 | 7 | Functions | - |
| python-quest-v1 | 8 | Dictionaries | - |
| python-quest-v1 | 9 | Build a game | - |
| cpp-quest-v1 | 1 | Hello, World | - |
| cpp-quest-v1 | 2 | Variables | - |
| cpp-quest-v1 | 3 | Input & text | - |
| cpp-quest-v1 | 4 | Decisions | - |
| cpp-quest-v1 | 5 | Loops | - |
| cpp-quest-v1 | 6 | Functions | - |
| cpp-quest-v1 | 7 | Arrays & vectors | - |
| cpp-quest-v1 | 8 | Structs | - |
| cpp-quest-v1 | 9 | Pointers | - |
| shell-quest-v1 | 1 | Where am I? | beginner |
| shell-quest-v1 | 2 | Make things | beginner |
| shell-quest-v1 | 3 | Copy, move, delete | beginner |
| shell-quest-v1 | 4 | Read files | beginner |
| shell-quest-v1 | 5 | Pipes | beginner |
| shell-quest-v1 | 6 | Wildcards & search | beginner |
| shell-quest-v1 | 7 | Your first script | beginner |
| shell-quest-v1 | 8 | Text tools | intermediate |
| shell-quest-v1 | 9 | Substitution & quoting | intermediate |
| shell-quest-v1 | 10 | Permissions & links | intermediate |
| shell-quest-v1 | 11 | Streams & xargs | intermediate |
| shell-quest-v1 | 12 | Decisions | advanced |
| shell-quest-v1 | 13 | Loops & numbers | advanced |
| shell-quest-v1 | 14 | Functions & arguments | advanced |
| shell-quest-v1 | 15 | Real scripts | advanced |
| shell-quest-v1 | 16 | awk & sed craft | expert |
| shell-quest-v1 | 17 | Processes & jobs | expert |
| shell-quest-v1 | 18 | Pipeline mastery | expert |
| shell-quest-v1 | 19 | Safe, debuggable scripts | expert |
| harbor-quest-v1 | 1 | Hello, Docker | beginner |
| harbor-quest-v1 | 2 | Images | beginner |
| harbor-quest-v1 | 3 | Containers | beginner |
| harbor-quest-v1 | 4 | Ports & networks | beginner |
| harbor-quest-v1 | 5 | Volumes & settings | beginner |
| harbor-quest-v1 | 6 | Build an image | beginner |
| harbor-quest-v1 | 7 | Compose | beginner |
| harbor-quest-v1 | 8 | Meet the cluster | beginner |
| harbor-quest-v1 | 9 | Deployments | beginner |
| harbor-quest-v1 | 10 | Services | beginner |
| harbor-quest-v1 | 11 | Rolling updates | beginner |
| harbor-quest-v1 | 12 | Declarative YAML | beginner |
| ds-quest-v1 | 1 | Arrays | - |
| ds-quest-v1 | 2 | Stacks | - |
| ds-quest-v1 | 3 | Queues | - |
| ds-quest-v1 | 4 | Linked lists | - |
| ds-quest-v1 | 5 | Maps & sets | - |
| ds-quest-v1 | 6 | Trees | - |
| net-quest-v1 | 1 | Layers and packets | - |
| net-quest-v1 | 2 | MAC and ARP | - |
| net-quest-v1 | 3 | IP addressing | - |
| net-quest-v1 | 4 | Routing and the gateway | - |
| net-quest-v1 | 5 | NAT and public networks | - |
| net-quest-v1 | 6 | Names and DNS | - |
| net-quest-v1 | 7 | Resolvers and caches | - |
| agent-quest-v1 | 1 | The agent loop | core |
| agent-quest-v1 | 2 | Context and tokens | core |
| agent-quest-v1 | 3 | Prompt structure | core |
| agent-quest-v1 | 4 | Memory | core |
| agent-quest-v1 | 5 | Skills and MCP | core |
| agent-quest-v1 | 6 | Hooks, plugins and subagents | core |
| agent-quest-v1 | 7 | Safety | core |
| agent-quest-v1 | 8 | Explore, plan, implement | dev |
| agent-quest-v1 | 9 | Test, review, PR | dev |
| agent-quest-v1 | 10 | Subagents, parallel work, worktrees | dev |
| agent-quest-v1 | 11 | Hooks for lint, format, guards | dev |
| agent-quest-v1 | 12 | Slash commands and repo skills | dev |
| agent-quest-v1 | 13 | MCP for trackers, docs and browsers | dev |
| agent-quest-v1 | 14 | CI and headless | dev |
| agent-quest-v1 | 15 | Writing a project CLAUDE.md | dev |
| agent-quest-v1 | 16 | Schedules and reminders | personal |
| agent-quest-v1 | 17 | Writing and research | personal |
| agent-quest-v1 | 18 | Files and documents | personal |
| agent-quest-v1 | 19 | Personal MCP | personal |
| agent-quest-v1 | 20 | Personal skills and commands | personal |
| agent-quest-v1 | 21 | Audit what is loaded | tune |
| agent-quest-v1 | 22 | Trim, dedupe, move rare rules | tune |
| agent-quest-v1 | 23 | Measure, then cut | tune |
| rust-quest-v1 | 1 | Hello, Rust | - |
| rust-quest-v1 | 2 | Types and numbers | - |
| rust-quest-v1 | 3 | Functions and flow | - |
| rust-quest-v1 | 4 | Ownership | - |
| rust-quest-v1 | 5 | Borrowing | - |
| rust-quest-v1 | 6 | Structs and methods | - |
| rust-quest-v1 | 7 | Enums and match | - |
| rust-quest-v1 | 8 | Vec and HashMap | - |
| rust-quest-v1 | 9 | Errors with Result | - |
| rust-quest-v1 | 10 | Lifetimes | - |
| rust-quest-v1 | 11 | Traits and generics | - |
| rust-quest-v1 | 12 | Closures and iterators | - |
| rust-quest-v1 | 13 | The tide ledger | - |
