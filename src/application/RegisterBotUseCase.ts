import crypto from "node:crypto";
import { Bot } from "../domain/Bot.js";
import { IBotRepo } from "../domain/interfaces/IBotRepo.js";
import { ITelegramAdapter } from "../domain/interfaces/ITelegramAdapter.js";

interface RegisterBotInput {
  token: string;
  name: string;
  project_key: string;
}

interface RegisterBotResult {
  id: string;
  name: string;
  project_key: string;
}

export class RegisterBotUseCase {
  constructor(
    private readonly botRepo: IBotRepo,
    private readonly telegramAdapter: ITelegramAdapter
  ) {}

  execute(input: RegisterBotInput): RegisterBotResult {
    const bot: Bot = {
      id: crypto.randomUUID(),
      name: input.name,
      project_key: input.project_key,
      chat_id: null,
      created_at: Date.now(),
    };

    this.botRepo.save(bot, input.token);
    this.telegramAdapter.startPolling(bot.id, input.token, (chatId) =>
      this.botRepo.updateChatId(bot.id, chatId)
    );

    return { id: bot.id, name: bot.name, project_key: bot.project_key };
  }
}
