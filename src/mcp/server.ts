import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { NotifyUseCase } from "../application/NotifyUseCase.js";
import { RequestApprovalUseCase } from "../application/RequestApprovalUseCase.js";
import { AskInputUseCase } from "../application/AskInputUseCase.js";
import { ListBotsUseCase } from "../application/ListBotsUseCase.js";
import { RegisterBotUseCase } from "../application/RegisterBotUseCase.js";

export interface UseCases {
  notify: NotifyUseCase;
  requestApproval: RequestApprovalUseCase;
  askInput: AskInputUseCase;
  listBots: ListBotsUseCase;
  registerBot: RegisterBotUseCase;
}

export function createMcpServer(useCases: UseCases): McpServer {
  const server = new McpServer({ name: "miu", version: "1.0.0" });

  server.tool(
    "notify",
    "Send a fire-and-forget notification to the operator via Telegram.",
    {
      bot_id: z.string().describe("ID of the registered bot to use"),
      message: z.string().describe("Message text to send"),
    },
    async ({ bot_id, message }) => {
      try {
        await useCases.notify.execute(bot_id, message);
        return { content: [{ type: "text" as const, text: "Notification sent." }] };
      } catch (err) {
        return { isError: true, content: [{ type: "text" as const, text: (err as Error).message }] };
      }
    }
  );

  server.tool(
    "request_approval",
    "Send a question with button options to the operator and block until they tap one (max 5 minutes).",
    {
      bot_id: z.string().describe("ID of the registered bot to use"),
      question: z.string().describe("Question to ask the operator"),
      options: z.array(z.string()).min(1).describe("Button labels — operator taps one"),
    },
    async ({ bot_id, question, options }) => {
      try {
        const chosen = await useCases.requestApproval.execute(bot_id, question, options);
        return { content: [{ type: "text" as const, text: chosen }] };
      } catch (err) {
        return { isError: true, content: [{ type: "text" as const, text: (err as Error).message }] };
      }
    }
  );

  server.tool(
    "ask_input",
    "Send a prompt to the operator and block until they reply with freetext (max 5 minutes).",
    {
      bot_id: z.string().describe("ID of the registered bot to use"),
      prompt: z.string().describe("Prompt message shown to the operator"),
    },
    async ({ bot_id, prompt }) => {
      try {
        const reply = await useCases.askInput.execute(bot_id, prompt);
        return { content: [{ type: "text" as const, text: reply }] };
      } catch (err) {
        return { isError: true, content: [{ type: "text" as const, text: (err as Error).message }] };
      }
    }
  );

  server.tool(
    "list_bots",
    "List all registered bots and their activation status.",
    {},
    async () => {
      const bots = useCases.listBots.execute();
      return {
        content: [{ type: "text" as const, text: JSON.stringify(bots, null, 2) }],
      };
    }
  );

  server.tool(
    "register_bot",
    "Register a new Telegram bot. After registration, send any message to the bot on Telegram to activate it.",
    {
      token: z.string().describe("Telegram bot token from @BotFather"),
      name: z.string().describe("Human-readable label for this bot"),
      project_key: z.string().describe("Key identifying which project this bot serves"),
    },
    async ({ token, name, project_key }) => {
      try {
        const result = useCases.registerBot.execute({ token, name, project_key });
        return {
          content: [
            {
              type: "text" as const,
              text: `Bot registered with ID: ${result.id}. Send any message to the bot on Telegram to activate it.`,
            },
          ],
        };
      } catch (err) {
        return { isError: true, content: [{ type: "text" as const, text: (err as Error).message }] };
      }
    }
  );

  return server;
}
