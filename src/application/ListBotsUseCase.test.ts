import { jest, describe, it, expect } from "@jest/globals";
import { ListBotsUseCase } from "./ListBotsUseCase.js";
import { IBotRepo } from "../domain/interfaces/IBotRepo.js";
import { Bot } from "../domain/Bot.js";

function makeRepo(bots: Bot[]): jest.Mocked<IBotRepo> {
  return {
    findAll: jest.fn().mockReturnValue(bots) as jest.Mocked<IBotRepo>["findAll"],
    findById: jest.fn(),
    save: jest.fn(),
    getToken: jest.fn(),
    updateChatId: jest.fn(),
  };
}

describe("ListBotsUseCase", () => {
  it("maps bots to view with activated flag", () => {
    const repo = makeRepo([
      { id: "b1", name: "Bot 1", project_key: "proj1", chat_id: "123", created_at: 1 },
      { id: "b2", name: "Bot 2", project_key: "proj2", chat_id: null, created_at: 2 },
    ]);

    const result = new ListBotsUseCase(repo).execute();

    expect(result).toEqual([
      { id: "b1", name: "Bot 1", project_key: "proj1", activated: true },
      { id: "b2", name: "Bot 2", project_key: "proj2", activated: false },
    ]);
  });

  it("returns empty array when no bots registered", () => {
    expect(new ListBotsUseCase(makeRepo([])).execute()).toEqual([]);
  });

  it("does not include chat_id or created_at in result", () => {
    const repo = makeRepo([
      { id: "b1", name: "B", project_key: "p", chat_id: "123", created_at: 1 },
    ]);
    const result = new ListBotsUseCase(repo).execute();
    expect(result[0]).not.toHaveProperty("chat_id");
    expect(result[0]).not.toHaveProperty("created_at");
  });
});
