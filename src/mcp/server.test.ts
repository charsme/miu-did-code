import { describe, it, expect, jest } from "@jest/globals";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createMcpServer, UseCases } from "./server.js";
import { NotifyUseCase } from "../application/NotifyUseCase.js";
import { RequestApprovalUseCase } from "../application/RequestApprovalUseCase.js";
import { AskInputUseCase } from "../application/AskInputUseCase.js";
import { ListBotsUseCase } from "../application/ListBotsUseCase.js";
import { RegisterBotUseCase } from "../application/RegisterBotUseCase.js";

function makeUseCases(overrides: Partial<UseCases> = {}): UseCases {
  return {
    notify: { execute: jest.fn<() => Promise<void>>().mockResolvedValue(undefined) } as unknown as NotifyUseCase,
    requestApproval: { execute: jest.fn<() => Promise<string>>().mockResolvedValue("Yes") } as unknown as RequestApprovalUseCase,
    askInput: { execute: jest.fn<() => Promise<string>>().mockResolvedValue("some input") } as unknown as AskInputUseCase,
    listBots: {
      execute: jest.fn<() => object[]>().mockReturnValue([
        { id: "b1", name: "Bot", project_key: "proj", activated: true },
      ]),
    } as unknown as ListBotsUseCase,
    registerBot: {
      execute: jest.fn<() => object>().mockReturnValue({ id: "new-id", name: "NewBot", project_key: "proj" }),
    } as unknown as RegisterBotUseCase,
    ...overrides,
  };
}

async function setupClient(useCases: UseCases) {
  const server = createMcpServer(useCases);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  const client = new Client({ name: "test-client", version: "1.0.0" });
  await client.connect(clientTransport);
  return client;
}

describe("MCP server tools", () => {
  describe("notify", () => {
    it("calls notify use case and returns success text", async () => {
      const useCases = makeUseCases();
      const client = await setupClient(useCases);

      const result = await client.callTool({
        name: "notify",
        arguments: { bot_id: "b1", message: "Hello" },
      });

      expect(useCases.notify.execute).toHaveBeenCalledWith("b1", "Hello");
      expect(result.content).toEqual([{ type: "text", text: "Notification sent." }]);
    });

    it("returns isError when use case throws", async () => {
      const useCases = makeUseCases({
        notify: {
          execute: jest.fn<() => Promise<void>>().mockRejectedValue(new Error("Bot b1 not found")),
        } as unknown as NotifyUseCase,
      });
      const client = await setupClient(useCases);

      const result = await client.callTool({
        name: "notify",
        arguments: { bot_id: "b1", message: "Hi" },
      });

      expect(result.isError).toBe(true);
      expect((result.content as Array<{ text: string }>)[0].text).toBe("Bot b1 not found");
    });
  });

  describe("request_approval", () => {
    it("calls use case and returns chosen option", async () => {
      const useCases = makeUseCases();
      const client = await setupClient(useCases);

      const result = await client.callTool({
        name: "request_approval",
        arguments: { bot_id: "b1", question: "Deploy?", options: ["Yes", "No"] },
      });

      expect(useCases.requestApproval.execute).toHaveBeenCalledWith("b1", "Deploy?", ["Yes", "No"]);
      expect(result.content).toEqual([{ type: "text", text: "Yes" }]);
    });
  });

  describe("ask_input", () => {
    it("calls use case and returns reply", async () => {
      const client = await setupClient(makeUseCases());

      const result = await client.callTool({
        name: "ask_input",
        arguments: { bot_id: "b1", prompt: "Branch name?" },
      });

      expect(result.content).toEqual([{ type: "text", text: "some input" }]);
    });
  });

  describe("list_bots", () => {
    it("returns JSON list of bots", async () => {
      const client = await setupClient(makeUseCases());

      const result = await client.callTool({ name: "list_bots", arguments: {} });

      const text = (result.content as Array<{ text: string }>)[0].text;
      expect(JSON.parse(text)).toEqual([
        { id: "b1", name: "Bot", project_key: "proj", activated: true },
      ]);
    });
  });

  describe("register_bot", () => {
    it("calls use case and returns confirmation with bot id", async () => {
      const client = await setupClient(makeUseCases());

      const result = await client.callTool({
        name: "register_bot",
        arguments: { token: "tok", name: "NewBot", project_key: "proj" },
      });

      const text = (result.content as Array<{ text: string }>)[0].text;
      expect(text).toContain("new-id");
      expect(text).toContain("Telegram");
    });
  });
});
