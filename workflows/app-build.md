# App-Build Loop

1. /spec: human writes `specs/<feat>.md` -> planner.remember Requirement
2. /plan: `opencode run planner "build <feat>"` -> `plans/<feat>.md`
3. /build: for each T in plan: `opencode run builder "implement T1 from plans/<feat>.md"`
4. /fix: on fail: `opencode run fixer "<error> in <file>"` -> must create FIXED_BY edge
5. /promote: `opencode run librarian` nightly

Memory check: `npx tsx -e "import('./memory/graph.js').then(async m=>console.log(await m.recall('<feat>')))"` must show cites.

Test end-to-end:

bash

npm run sync:providers
npx tsx .opencode/mcp/memory-server.ts --smoke
opencode run planner "add contacts table with shadcn DataTable"
opencode run builder "implement T1 from plans/contacts-table.md"
opencode run fixer "TS error in app/items/page.tsx"
opencode run librarian

Done = second session remembers first session's decision with file:line cite, and switching task==code from ollama-local to openrouter to nvidia-nim is 1 line in providers.yaml + sync.
