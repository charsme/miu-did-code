import { Bot } from "../Bot.js";

export interface IBotRepo {
  findById(id: string): Bot | null;
  findAll(): Bot[];
  save(bot: Bot, token: string): void;
  getToken(botId: string): string | null;
  updateChatId(botId: string, chatId: string): void;
}
