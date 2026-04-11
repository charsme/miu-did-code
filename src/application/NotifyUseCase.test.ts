import { jest, describe, it, expect } from "@jest/globals";
import { NotifyUseCase } from "./NotifyUseCase.js";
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

function makeAdapter(): jest.Mocked<ITelegramAdapter> {
  const mockAdapter = {
    startPolling: jest.fn(),
    sendNotification: jest.fn(),
    sendApproval: jest.fn(),
    sendPrompt: jest.fn(),
    stopAll: jest.fn(),
  } as jest.Mocked<ITelegramAdapter>;

  mockAdapter.sendNotification.mockResolvedValue(void 0);
  return mockAdapter;
}

const activatedBot: Bot = {
  id: "b1", name: "Bot", project_key: "proj", chat_id: "12345", created_at: 1,
};

describe("NotifyUseCase", () => {
  it("sends notification to chatId when bot is activated", async () => {
    const adapter = makeAdapter();
    await new NotifyUseCase(makeRepo(activatedBot), adapter).execute("b1", "Hello!");
    expect(adapter.sendNotification).toHaveBeenCalledWith("b1", "12345", "Hello!");
  });

  it("throws when bot not found", async () => {
    await expect(
      new NotifyUseCase(makeRepo(null), makeAdapter()).execute("unknown", "Hi")
    ).rejects.toThrow("Bot unknown not found");
  });

  it("throws when bot not yet activated", async () => {
    const inactiveBot: Bot = { ...activatedBot, chat_id: null };
    await expect(
      new NotifyUseCase(makeRepo(inactiveBot), makeAdapter()).execute("b1", "Hi")
    ).rejects.toThrow("not yet activated");
  });
});
