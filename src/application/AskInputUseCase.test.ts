import { jest, describe, it, expect } from "@jest/globals";
import { AskInputUseCase } from "./AskInputUseCase.js";
import { IBotRepo } from "../domain/interfaces/IBotRepo.js";
import { ITelegramAdapter } from "../domain/interfaces/ITelegramAdapter.js";
import { Bot } from "../domain/Bot.js";

function makeRepo(bot: Bot | null): jest.Mocked<IBotRepo> {
  return {
    findById: jest.fn().mockReturnValue(bot) as jest.Mocked<IBotRepo>["findById"],
    findAll: jest.fn(),
    save: jest.fn(),
    getToken: jest.fn(),
    updateChatId: jest.fn(),
  };
}

function makeAdapter(reply = "user reply"): jest.Mocked<ITelegramAdapter> {
  const mockAdapter = {
    startPolling: jest.fn(),
    sendNotification: jest.fn(),
    sendApproval: jest.fn(),
    sendPrompt: jest.fn(),
    stopAll: jest.fn(),
  } as jest.Mocked<ITelegramAdapter>;

  mockAdapter.sendPrompt.mockResolvedValue(reply);
  return mockAdapter;
}

const activatedBot: Bot = {
  id: "b1", name: "Bot", project_key: "proj", chat_id: "12345", created_at: 1,
};

describe("AskInputUseCase", () => {
  it("calls sendPrompt with chatId and returns reply", async () => {
    const adapter = makeAdapter("feature/my-branch");
    const result = await new AskInputUseCase(makeRepo(activatedBot), adapter).execute(
      "b1", "Branch name?"
    );
    expect(adapter.sendPrompt).toHaveBeenCalledWith("b1", "12345", "Branch name?");
    expect(result).toBe("feature/my-branch");
  });

  it("throws when bot not found", async () => {
    await expect(
      new AskInputUseCase(makeRepo(null), makeAdapter()).execute("x", "?")
    ).rejects.toThrow("not found");
  });

  it("throws when bot not yet activated", async () => {
    const inactiveBot: Bot = { ...activatedBot, chat_id: null };
    await expect(
      new AskInputUseCase(makeRepo(inactiveBot), makeAdapter()).execute("b1", "?")
    ).rejects.toThrow("not yet activated");
  });
});
