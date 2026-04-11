import Database from "better-sqlite3";
import { SqliteBotRepo } from "./infrastructure/SqliteBotRepo.js";
import { TelegramAdapter } from "./infrastructure/TelegramAdapter.js";
import { RegisterBotUseCase } from "./application/RegisterBotUseCase.js";
import { ListBotsUseCase } from "./application/ListBotsUseCase.js";
import { NotifyUseCase } from "./application/NotifyUseCase.js";
import { RequestApprovalUseCase } from "./application/RequestApprovalUseCase.js";
import { AskInputUseCase } from "./application/AskInputUseCase.js";
import { createMcpServer } from "./mcp/server.js";
import { startHttpServer } from "./mcp/transport.js";

const SQLITE_DB_PATH = process.env.SQLITE_DB_PATH ?? "./miu.db";
const PORT = parseInt(process.env.PORT ?? "3000", 10);

const db = new Database(SQLITE_DB_PATH);
const botRepo = new SqliteBotRepo(db);
const telegramAdapter = new TelegramAdapter();

// Restore polling for all bots persisted from previous runs
for (const bot of botRepo.findAll()) {
  const token = botRepo.getToken(bot.id);
  if (token) {
    telegramAdapter.startPolling(bot.id, token, (chatId) =>
      botRepo.updateChatId(bot.id, chatId)
    );
  }
}

const useCases = {
  notify: new NotifyUseCase(botRepo, telegramAdapter),
  requestApproval: new RequestApprovalUseCase(botRepo, telegramAdapter),
  askInput: new AskInputUseCase(botRepo, telegramAdapter),
  listBots: new ListBotsUseCase(botRepo),
  registerBot: new RegisterBotUseCase(botRepo, telegramAdapter),
};

const mcpServer = createMcpServer(useCases);
startHttpServer(mcpServer, PORT);

process.on("SIGTERM", () => {
  telegramAdapter.stopAll();
  db.close();
  process.exit(0);
});
