import { IBotRepo } from "../domain/interfaces/IBotRepo.js";
import { ITelegramAdapter } from "../domain/interfaces/ITelegramAdapter.js";

export class NotifyUseCase {
  constructor(
    private readonly botRepo: IBotRepo,
    private readonly telegramAdapter: ITelegramAdapter
  ) {}

  async execute(botId: string, message: string): Promise<void> {
    const bot = this.botRepo.findById(botId);
    if (!bot) throw new Error(`Bot ${botId} not found`);
    if (!bot.chat_id)
      throw new Error(
        "Bot not yet activated — send any message to the bot on Telegram first."
      );
    await this.telegramAdapter.sendNotification(botId, bot.chat_id, message);
  }
}
