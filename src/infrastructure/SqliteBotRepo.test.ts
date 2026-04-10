import Database from "better-sqlite3";
import { SqliteBotRepo } from "./SqliteBotRepo.js";
import { Bot } from "../domain/Bot.js";

function makeBot(overrides: Partial<Bot> = {}): Bot {
  return {
    id: "bot-1",
    name: "Test Bot",
    project_key: "my-project",
    chat_id: null,
    created_at: 1000,
    ...overrides,
  };
}

describe("SqliteBotRepo", () => {
  let db: Database.Database;
  let repo: SqliteBotRepo;

  beforeEach(() => {
    db = new Database(":memory:");
    repo = new SqliteBotRepo(db);
  });

  afterEach(() => {
    db.close();
  });

  it("saves and retrieves a bot by id", () => {
    const bot = makeBot();
    repo.save(bot, "token-123");
    expect(repo.findById("bot-1")).toEqual(bot);
  });

  it("returns null for unknown id", () => {
    expect(repo.findById("unknown")).toBeNull();
  });

  it("findAll returns all saved bots", () => {
    repo.save(makeBot({ id: "b1", name: "Bot 1" }), "tok1");
    repo.save(makeBot({ id: "b2", name: "Bot 2" }), "tok2");
    const all = repo.findAll();
    expect(all).toHaveLength(2);
    expect(all.map((b) => b.id)).toEqual(expect.arrayContaining(["b1", "b2"]));
  });

  it("getToken returns the stored token", () => {
    repo.save(makeBot(), "secret-token");
    expect(repo.getToken("bot-1")).toBe("secret-token");
  });

  it("getToken returns null for unknown bot", () => {
    expect(repo.getToken("unknown")).toBeNull();
  });

  it("updateChatId persists the chat_id", () => {
    repo.save(makeBot(), "tok");
    repo.updateChatId("bot-1", "99999");
    expect(repo.findById("bot-1")?.chat_id).toBe("99999");
  });

  it("findAll does not include token in returned bots", () => {
    repo.save(makeBot(), "secret");
    const bots = repo.findAll();
    expect(bots[0]).not.toHaveProperty("token");
  });
});
