import { IBotRepo } from "../domain/interfaces/IBotRepo.js";

interface BotView {
  id: string;
  name: string;
  project_key: string;
  activated: boolean;
}

export class ListBotsUseCase {
  constructor(private readonly botRepo: IBotRepo) {}

  execute(): BotView[] {
    return this.botRepo.findAll().map((bot) => ({
      id: bot.id,
      name: bot.name,
      project_key: bot.project_key,
      activated: bot.chat_id !== null,
    }));
  }
}
