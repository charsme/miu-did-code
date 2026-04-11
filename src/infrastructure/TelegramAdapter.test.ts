import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import TelegramBot from "node-telegram-bot-api";
import { TelegramAdapter } from "./TelegramAdapter.js";

function makeMockBot() {
  return {
    on: jest.fn<(...args: unknown[]) => void>(),
    sendMessage: jest.fn<() => Promise<{ message_id: number }>>().mockResolvedValue({ message_id: 1 }),
    answerCallbackQuery: jest.fn<() => Promise<boolean>>().mockResolvedValue(true),
    stopPolling: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
  };
}

type MockBot = ReturnType<typeof makeMockBot>;

function makeAdapter() {
  const mockBot = makeMockBot();
  const adapter = new TelegramAdapter(
    (_token, _opts) => mockBot as unknown as TelegramBot
  );
  return { adapter, mockBot };
}

function getHandler(mockBot: MockBot, event: "message" | "callback_query") {
  const call = mockBot.on.mock.calls.find((c: unknown[]) => c[0] === event);
  if (!call) throw new Error(`No handler registered for "${event}"`);
  return call[1] as (...args: unknown[]) => void;
}

describe("TelegramAdapter", () => {
  describe("startPolling", () => {
    it("registers message and callback_query handlers", () => {
      const { adapter, mockBot } = makeAdapter();
      adapter.startPolling("bot-1", "token-abc", jest.fn());
      expect(mockBot.on).toHaveBeenCalledWith("message", expect.any(Function));
      expect(mockBot.on).toHaveBeenCalledWith("callback_query", expect.any(Function));
    });

    it("calls onFirstMessage with string chat_id on first incoming message", () => {
      const { adapter, mockBot } = makeAdapter();
      const onFirst = jest.fn();
      adapter.startPolling("bot-1", "token-abc", onFirst);

      const handler = getHandler(mockBot, "message");
      handler({ chat: { id: 999 }, text: "hello" });

      expect(onFirst).toHaveBeenCalledWith("999");
    });

    it("calls onFirstMessage only once", () => {
      const { adapter, mockBot } = makeAdapter();
      const onFirst = jest.fn();
      adapter.startPolling("bot-1", "token-abc", onFirst);

      const handler = getHandler(mockBot, "message");
      handler({ chat: { id: 999 }, text: "first" });
      handler({ chat: { id: 999 }, text: "second" });

      expect(onFirst).toHaveBeenCalledTimes(1);
    });
  });

  describe("sendNotification", () => {
    it("sends message to chatId", async () => {
      const { adapter, mockBot } = makeAdapter();
      adapter.startPolling("bot-1", "token-abc", jest.fn());
      await adapter.sendNotification("bot-1", "123", "Hello!");
      expect(mockBot.sendMessage).toHaveBeenCalledWith("123", "Hello!");
    });

    it("throws if bot not registered", async () => {
      const { adapter } = makeAdapter();
      await expect(adapter.sendNotification("unknown", "123", "Hi")).rejects.toThrow(
        "Bot unknown not registered"
      );
    });
  });

  describe("sendApproval", () => {
    it("sends inline keyboard and resolves with tapped option", async () => {
      const { adapter, mockBot } = makeAdapter();
      adapter.startPolling("bot-1", "token-abc", jest.fn());

      const approvalPromise = adapter.sendApproval("bot-1", "456", "Proceed?", ["Yes", "No"]);

      const cbHandler = getHandler(mockBot, "callback_query");
      cbHandler({ id: "qid-1", message: { chat: { id: 456 } }, data: "Yes" });

      expect(await approvalPromise).toBe("Yes");
      expect(mockBot.answerCallbackQuery).toHaveBeenCalledWith("qid-1");
    });

    it("sends inline keyboard as a single row of buttons", async () => {
      const { adapter, mockBot } = makeAdapter();
      adapter.startPolling("bot-1", "token-abc", jest.fn());

      const approvalPromise = adapter.sendApproval("bot-1", "456", "Pick?", ["A", "B", "C"]);
      const cbHandler = getHandler(mockBot, "callback_query");
      cbHandler({ id: "q", message: { chat: { id: 456 } }, data: "A" });
      await approvalPromise;

      expect(mockBot.sendMessage).toHaveBeenCalledWith("456", "Pick?", {
        reply_markup: {
          inline_keyboard: [[
            { text: "A", callback_data: "A" },
            { text: "B", callback_data: "B" },
            { text: "C", callback_data: "C" },
          ]],
        },
      });
    });

    it("rejects after 5-minute timeout", async () => {
      jest.useFakeTimers();
      const { adapter } = makeAdapter();
      adapter.startPolling("bot-1", "token-abc", jest.fn());

      const approvalPromise = adapter.sendApproval("bot-1", "456", "Proceed?", ["Yes", "No"]);
      jest.advanceTimersByTime(5 * 60 * 1000 + 1);

      await expect(approvalPromise).rejects.toThrow("Request timed out");
      jest.useRealTimers();
    });

    it("rejects new request if one is already in flight for the same bot", async () => {
      const { adapter } = makeAdapter();
      adapter.startPolling("bot-1", "token-abc", jest.fn());

      adapter.sendApproval("bot-1", "456", "First?", ["Yes", "No"]).catch(() => {});
      await expect(
        adapter.sendApproval("bot-1", "456", "Second?", ["Yes", "No"])
      ).rejects.toThrow("already in flight");
    });
  });

  describe("sendPrompt", () => {
    it("sends message and resolves with operator reply text", async () => {
      const { adapter, mockBot } = makeAdapter();
      adapter.startPolling("bot-1", "token-abc", jest.fn());

      const promptPromise = adapter.sendPrompt("bot-1", "456", "What is the branch name?");

      const msgHandler = getHandler(mockBot, "message");
      // First message also triggers onFirstMessage (already mocked as jest.fn()) — that's fine
      msgHandler({ chat: { id: 456 }, text: "my-feature-branch" });

      expect(await promptPromise).toBe("my-feature-branch");
    });

    it("rejects after 5-minute timeout", async () => {
      jest.useFakeTimers();
      const { adapter } = makeAdapter();
      adapter.startPolling("bot-1", "token-abc", jest.fn());

      const promptPromise = adapter.sendPrompt("bot-1", "456", "Enter value:");
      jest.advanceTimersByTime(5 * 60 * 1000 + 1);

      await expect(promptPromise).rejects.toThrow("Request timed out");
      jest.useRealTimers();
    });
  });

  describe("stopAll", () => {
    it("calls stopPolling on all registered bots", () => {
      const { adapter, mockBot } = makeAdapter();
      adapter.startPolling("bot-1", "token-abc", jest.fn());
      adapter.stopAll();
      expect(mockBot.stopPolling).toHaveBeenCalled();
    });

    it("rejects in-flight pending request when stopAll is called", async () => {
      const { adapter } = makeAdapter();
      adapter.startPolling("bot-1", "token-abc", jest.fn());

      const promptPromise = adapter.sendPrompt("bot-1", "456", "Enter value:");
      adapter.stopAll();

      await expect(promptPromise).rejects.toThrow("Adapter stopped");
    });
  });

  describe("startPolling duplicate guard", () => {
    it("throws if startPolling is called twice for the same botId", () => {
      const { adapter } = makeAdapter();
      adapter.startPolling("bot-1", "token-abc", jest.fn());
      expect(() => adapter.startPolling("bot-1", "token-abc", jest.fn())).toThrow("already registered");
    });
  });
});
