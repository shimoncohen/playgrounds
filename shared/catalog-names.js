/* Chapter names and tier ranges of the programming quests, kept by hand; tests/courses/names.test.mjs fails when they drift
   from the real content. Ranges are 1-based and inclusive. */
(function (root) {
  const chapters = {
    'script-quest-v1': ['Say hello', 'Named boxes', 'True or false', 'Decisions', 'Loops', 'Lists', 'Functions', 'Objects', 'Array superpowers', 'Time travel', 'TypeScript', 'Node.js', 'Scope and closures', 'Destructuring and spread', 'Classes', 'Errors and try/catch', 'Modules', 'Map and Set', 'JSON', 'The event loop', 'Async fs and path', 'Events', 'A small HTTP server'],
    'typescript-quest-v1': ['Types and inference', 'Unions and narrowing', 'Aliases and interfaces', 'Typed functions', 'Arrays and tuples', 'Generics', 'Classes and access modifiers', 'Literal types and enums', 'Utility types', 'Modules', 'keyof and indexed access', 'Mapped types', 'Conditional types', 'Template literal types', '`tsconfig` and strict mode', 'Typing `fs` and `http`', '`node:test`', 'Final project: a typed CLI'],
    'python-quest-v1': ['First words', 'Variables', 'Math & text', 'Decisions', 'Lists', 'Loops', 'Functions', 'Dictionaries', 'Build a game'],
    'cpp-quest-v1': ['Hello, World', 'Variables', 'Input & text', 'Decisions', 'Loops', 'Functions', 'Arrays & vectors', 'Structs', 'Pointers'],
    'shell-quest-v1': ['Where am I?', 'Make things', 'Copy, move, delete', 'Read files', 'Pipes', 'Wildcards & search', 'Your first script', 'Text tools', 'Substitution & quoting', 'Permissions & links', 'Streams & xargs', 'Decisions', 'Loops & numbers', 'Functions & arguments', 'Real scripts', 'awk & sed craft', 'Processes & jobs', 'Pipeline mastery', 'Safe, debuggable scripts'],
    'harbor-quest-v1': ['Hello, Docker', 'Images', 'Containers', 'Ports & networks', 'Volumes & settings', 'Build an image', 'Compose', 'Meet the cluster', 'Deployments', 'Services', 'Rolling updates', 'Declarative YAML'],
    'ds-quest-v1': ['Arrays', 'Stacks', 'Queues', 'Linked lists', 'Maps & sets', 'Trees'],
    'net-quest-v1': ['Layers and packets', 'MAC and ARP', 'IP addressing', 'Routing and the gateway', 'NAT and public networks', 'Names and DNS', 'Resolvers and caches'],
    'agent-quest-v1': ['The agent loop', 'Context and tokens', 'Prompt structure', 'Memory', 'Skills and MCP', 'Hooks, plugins and subagents', 'Safety', 'Explore, plan, implement', 'Test, review, PR', 'Subagents, parallel work, worktrees', 'Hooks for lint, format, guards', 'Slash commands and repo skills', 'MCP for trackers, docs and browsers', 'CI and headless', 'Writing a project CLAUDE.md', 'Schedules and reminders', 'Writing and research', 'Files and documents', 'Personal MCP', 'Personal skills and commands', 'Audit what is loaded', 'Trim, dedupe, move rare rules', 'Measure, then cut'],
    'rust-quest-v1': ['Hello, Rust', 'Types and numbers', 'Functions and flow', 'Ownership', 'Borrowing', 'Structs and methods', 'Enums and match', 'Vec and HashMap', 'Errors with Result', 'Lifetimes', 'Traits and generics', 'Closures and iterators', 'The tide ledger'],
  };
  const tiers = {
    'script-quest-v1': [
      { id: 'beginner', label: 'Beginner', first: 1, last: 12 },
      { id: 'intermediate', label: 'Intermediate', first: 13, last: 23 },
    ],
    'typescript-quest-v1': [
      { id: 'beginner', label: 'Beginner', first: 1, last: 5 },
      { id: 'intermediate', label: 'Intermediate', first: 6, last: 10 },
      { id: 'advanced', label: 'Advanced', first: 11, last: 14 },
      { id: 'node', label: 'TypeScript with Node', first: 15, last: 18 },
    ],
    'shell-quest-v1': [
      { id: 'beginner', label: 'Beginner', first: 1, last: 7 },
      { id: 'intermediate', label: 'Intermediate', first: 8, last: 11 },
      { id: 'advanced', label: 'Advanced', first: 12, last: 15 },
      { id: 'expert', label: 'Expert', first: 16, last: 19 },
    ],
    'harbor-quest-v1': [
      { id: 'beginner', label: 'Beginner', first: 1, last: 12 },
    ],
  };
  root.CatalogNames = { chapters, tiers };
})(typeof window !== 'undefined' ? window : globalThis);
