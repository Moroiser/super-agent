// Native stdio transport; the trusted launcher supplies the client identity.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { SERVER_INFO, STDIO_CLIENT_ID } from "./config.js";
import { SERVER_INSTRUCTIONS } from "./instructions.js";
import { wrap, tools } from "../tools/index.js";

const server = new McpServer(SERVER_INFO, { instructions: SERVER_INSTRUCTIONS });

for (const item of tools) {
  const handler = wrap(item.name, item.handler, item.options);
  server.registerTool(
    item.name,
    {
      title: item.config.title,
      description: item.config.description,
      inputSchema: item.config.inputSchema ?? {},
      annotations: item.config.annotations,
    },
    async (args, extra) =>
      handler(args, {
        ...extra,
        authInfo: {
          subject: STDIO_CLIENT_ID,
          clientId: STDIO_CLIENT_ID,
          scopes: ["server.operator"],
        },
      }),
  );
}

const transport = new StdioServerTransport();
await server.connect(transport);

for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, async () => {
    try {
      await server.close();
    } finally {
      process.exit(0);
    }
  });
}
