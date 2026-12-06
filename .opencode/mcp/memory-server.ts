import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { remember, recall, forget, promote, neighbors } from "../../src/memory/graph.js";
import { routeChat, routeResearch } from "../../src/providers/router.js";

const server = new McpServer({ name: "orca-memory", version: "1.0.0" });

server.tool("recall", { query: z.string(), scope: z.string().optional(), k: z.number().optional() },
  async ({ query, scope, k }) => ({ content: [{ type: "text" as const, text: JSON.stringify(await recall(query, { scope, k: k || 8 }), null, 2) }] }));

server.tool("remember", {
  scope: z.enum(["global", "project", "session"]),
  type: z.enum(["Requirement", "Decision", "Pattern", "Component", "File", "API", "Error", "Fix", "UserPref", "Project"]),
  content: z.string(),
  entities: z.array(z.string()).optional(),
  cites: z.array(z.string()).optional(),
  links: z.array(z.object({ rel: z.enum(["IMPLEMENTS", "DEPENDS_ON", "FIXED_BY", "SUPERSEDES", "CONFLICTS_WITH", "TESTED_BY"]), to: z.string() })).optional()
}, async (m: any) => ({ content: [{ type: "text" as const, text: JSON.stringify({ id: await remember({ project: process.env.ORCA_PROJECT || 'default', ...m }) }) }] }));

server.tool("route_chat", { task: z.enum(["draft", "plan", "code", "review", "reasoning"]), prompt: z.string() },
  async ({ task, prompt }) => { const r = await routeChat(task, prompt); return { content: [{ type: "text" as const, text: `[via ${r.via}]\n${r.text}` }] }; });

server.tool("research", { query: z.string() },
  async ({ query }) => ({ content: [{ type: "text" as const, text: JSON.stringify(await routeResearch(query), null, 2) }] }));

server.tool("forget", { id: z.string() }, async ({ id }) => { forget(id); return { content: [{ type: "text" as const, text: "ok" }] }; });
server.tool("promote", { id: z.string() }, async ({ id }) => { promote(id); return { content: [{ type: "text" as const, text: "promoted to Pattern" }] }; });
server.tool("neighbors", { id: z.string() }, async ({ id }) => ({ content: [{ type: "text" as const, text: JSON.stringify(neighbors(id), null, 2) }] }));

async function main() {
  if (process.argv.includes('--smoke')) {
    console.log(await recall('test'));
    process.exit(0);
  }
  await server.connect(new StdioServerTransport());
}
main();
