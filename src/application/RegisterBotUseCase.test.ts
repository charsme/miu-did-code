import { jest, describe, it, expect } from "@jest/globals";
import { RegisterBotUseCase } from "./RegisterBotUseCase.js";
import { IBotRepo } from "../domain/interfaces/IBotRepo.js";
import { ITelegramAdapter } from "../domain/interfaces/ITelegramAdapter.js";

function makeMockRepo(): jest.Mocked<IBotRepo> {
  return {
    findById: jest.fn(),
    findAll: jest.fn(),
    save: jest.fn(),
    getToken: jest.fn(),
    updateChatId: jest.fn(),
  };
}

function makeMockAdapter(): jest.Mocked<ITelegramAdapter> {
  return {
    startPolling: jest.fn(),
    sendNotification: jest.fn(),
    sendApproval: jest.fn(),
    sendPrompt: jest.fn(),
    stopAll: jest.fn(),
  };
}

describe("RegisterBotUseCase", () => {
  it("saves the bot to the repo and starts polling", () => {
    const repo = makeMockRepo();
    const adapter = makeMockAdapter();
    const useCase = new RegisterBotUseCase(repo, adapter);

    const result = useCase.execute({ token: "tok", name: "MyBot", project_key: "proj" });

    expect(repo.save).toHaveBeenCalledWith(
      expect.objectContaining({ name: "MyBot", project_key: "proj", chat_id: null }),
      "tok"
    );
    expect(adapter.startPolling).toHaveBeenCalledWith(result.id, "tok", expect.any(Function));
  });

  it("returns id, name, project_key (no token)", () => {
    const repo = makeMockRepo();
    const adapter = makeMockAdapter();
    const result = new RegisterBotUseCase(repo, adapter).execute({
      token: "tok",
      name: "MyBot",
      project_key: "proj",
    });

    expect(result.id).toBeDefined();
    expect(result.name).toBe("MyBot");
    expect(result.project_key).toBe("proj");
    expect(result).not.toHaveProperty("token");
  });

  it("wires onFirstMessage callback to updateChatId", () => {
    const repo = makeMockRepo();
    const adapter = makeMockAdapter();
    const result = new RegisterBotUseCase(repo, adapter).execute({
      token: "tok",
      name: "MyBot",
      project_key: "proj",
    });

    const onFirstMessage = (adapter.startPolling.mock.calls[0] as unknown[])[2] as (chatId: string) => void;
    onFirstMessage("88888");

    expect(repo.updateChatId).toHaveBeenCalledWith(result.id, "88888");
  });
});
