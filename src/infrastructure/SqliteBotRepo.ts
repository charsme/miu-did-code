import Database from "better-sqlite3";
import { Bot } from "../domain/Bot.js";
import { IBotRepo } from "../domain/interfaces/IBotRepo.js";

export class SqliteBotRepo implements IBotRepo {
  constructor(private readonly db: Database.Database) {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS bots (
        id          TEXT PRIMARY KEY,
        token       TEXT NOT NULL,
        name        TEXT NOT NULL,
        project_key TEXT NOT NULL,
        chat_id     TEXT,
        created_at  INTEGER NOT NULL
      )
    `);
  }

  findById(id: string): Bot | null {
    const row = this.db
      .prepare("SELECT id, name, project_key, chat_id, created_at FROM bots WHERE id = ?")
      .get(id) as Bot | undefined;
    return row ?? null;
  }

  findAll(): Bot[] {
    return this.db
      .prepare("SELECT id, name, project_key, chat_id, created_at FROM bots")
      .all() as Bot[];
  }

  save(bot: Bot, token: string): void {
    this.db
      .prepare(
        "INSERT INTO bots (id, token, name, project_key, chat_id, created_at) VALUES (?, ?, ?, ?, ?, ?)"
      )
      .run(bot.id, token, bot.name, bot.project_key, bot.chat_id, bot.created_at);
  }

  getToken(botId: string): string | null {
    const row = this.db
      .prepare("SELECT token FROM bots WHERE id = ?")
      .get(botId) as { token: string } | undefined;
    return row?.token ?? null;
  }

  updateChatId(botId: string, chatId: string): void {
    this.db.prepare("UPDATE bots SET chat_id = ? WHERE id = ?").run(chatId, botId);
  }
}
