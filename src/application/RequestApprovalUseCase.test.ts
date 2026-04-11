import { jest, describe, it, expect } from "@jest/globals";
import { RequestApprovalUseCase } from "./RequestApprovalUseCase.js";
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

function makeAdapter(resolved = "Yes"): jest.Mocked<ITelegramAdapter> {
  const mockAdapter = {
    startPolling: jest.fn(),
    sendNotification: jest.fn(),
    sendApproval: jest.fn(),
    sendPrompt: jest.fn(),
    stopAll: jest.fn(),
  } as jest.Mocked<ITelegramAdapter>;

  mockAdapter.sendApproval.mockResolvedValue(resolved);
  return mockAdapter;
}

const activatedBot: Bot = {
  id: "b1", name: "Bot", project_key: "proj", chat_id: "12345", created_at: 1,
};

describe("RequestApprovalUseCase", () => {
  it("calls sendApproval with chatId and returns chosen option", async () => {
    const adapter = makeAdapter("No");
    const result = await new RequestApprovalUseCase(makeRepo(activatedBot), adapter).execute(
      "b1", "Deploy?", ["Yes", "No"]
    );
    expect(adapter.sendApproval).toHaveBeenCalledWith("b1", "12345", "Deploy?", ["Yes", "No"]);
    expect(result).toBe("No");
  });

  it("throws when bot not found", async () => {
    await expect(
      new RequestApprovalUseCase(makeRepo(null), makeAdapter()).execute("x", "?", ["Y"])
    ).rejects.toThrow("not found");
  });

  it("throws when bot not yet activated", async () => {
    const inactiveBot: Bot = { ...activatedBot, chat_id: null };
    await expect(
      new RequestApprovalUseCase(makeRepo(inactiveBot), makeAdapter()).execute("b1", "?", ["Y"])
    ).rejects.toThrow("not yet activated");
  });
});
