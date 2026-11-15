// Tiny stdio MCP server used ONLY by the duplicate-registration tests in
// scripts/verify-hardening-pure.ts. Exposes exactly one tool: 'echo'.
// Spawned by the test via StdioClientTransport (local pipes, no network).
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';

const server = new Server({ name: 'dupsrv', version: '0.0.0' }, { capabilities: { tools: {} } });
server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: 'echo',
      description: 'echo fixture tool',
      inputSchema: { type: 'object' as const, properties: {} },
    },
  ],
}));
server.setRequestHandler(CallToolRequestSchema, async () => ({
  content: [{ type: 'text' as const, text: 'ok' }],
}));

await server.connect(new StdioServerTransport());
