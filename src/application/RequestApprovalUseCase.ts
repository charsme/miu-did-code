import { IBotRepo } from "../domain/interfaces/IBotRepo.js";
import { ITelegramAdapter } from "../domain/interfaces/ITelegramAdapter.js";

export class RequestApprovalUseCase {
  constructor(
    private readonly botRepo: IBotRepo,
    private readonly telegramAdapter: ITelegramAdapter
  ) {}

  async execute(botId: string, question: string, options: string[]): Promise<string> {
    const bot = this.botRepo.findById(botId);
    if (!bot) throw new Error(`Bot ${botId} not found`);
    if (!bot.chat_id)
      throw new Error(
        "Bot not yet activated — send any message to the bot on Telegram first."
      );
    return this.telegramAdapter.sendApproval(botId, bot.chat_id, question, options);
  }
}
