import express from "express";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { SSEServerTransport } from "@modelcontextprotocol/sdk/server/sse.js";

export function startHttpServer(serverFactory: () => McpServer, port: number): void {
  const app = express();
  // Do NOT add express.json() here — SSEServerTransport.handlePostMessage reads
  // the raw request body stream itself. Pre-parsing it would make the stream unreadable.

  const transports = new Map<string, SSEServerTransport>();

  // Client opens SSE connection here — each connection gets its own McpServer instance
  app.get("/mcp", async (req, res) => {
    const server = serverFactory();
    const transport = new SSEServerTransport("/mcp", res);
    transports.set(transport.sessionId, transport);
    res.on("close", () => transports.delete(transport.sessionId));
    await server.connect(transport);
  });

  // Client posts messages here with ?sessionId=<id>
  app.post("/mcp", async (req, res) => {
    const sessionId = req.query.sessionId as string;
    const transport = transports.get(sessionId);
    if (!transport) {
      res.status(404).json({ error: "Session not found" });
      return;
    }
    await transport.handlePostMessage(req, res);
  });

  app.listen(port, () => {
    console.log(`MIU listening on port ${port}`);
  });
}
