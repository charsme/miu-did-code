import TelegramBot from "node-telegram-bot-api";
import crypto from "node:crypto";
import { ITelegramAdapter } from "../domain/interfaces/ITelegramAdapter.js";
import { PendingRequest } from "../domain/PendingRequest.js";

type BotFactory = (
  token: string,
  options: TelegramBot.ConstructorOptions
) => TelegramBot;

interface BotState {
  bot: TelegramBot;
  chatIdCaptured: boolean;
  pending: PendingRequest | null;
}

export class TelegramAdapter implements ITelegramAdapter {
  private bots = new Map<string, BotState>();

  constructor(
    private readonly createBot: BotFactory = (token, options) =>
      new TelegramBot(token, options)
  ) {}

  startPolling(
    botId: string,
    token: string,
    onFirstMessage: (chatId: string) => void
  ): void {
    if (this.bots.has(botId)) {
      throw new Error(`Bot ${botId} is already registered`);
    }

    const bot = this.createBot(token, { polling: true });
    const state: BotState = { bot, chatIdCaptured: false, pending: null };
    this.bots.set(botId, state);

    bot.on("message", (msg: TelegramBot.Message) => {
      const chatId = String(msg.chat.id);

      if (!state.chatIdCaptured) {
        state.chatIdCaptured = true;
        onFirstMessage(chatId);
      }

      if (
        state.pending?.type === "input" &&
        state.pending.chatId === chatId &&
        msg.text !== undefined
      ) {
        const pending = state.pending;
        state.pending = null;
        clearTimeout(pending.timeoutHandle);
        pending.resolve(msg.text);
      }
    });

    bot.on("callback_query", (query: TelegramBot.CallbackQuery) => {
      if (!query.message) return;
      const chatId = String(query.message.chat.id);
      bot.answerCallbackQuery(query.id).catch((err: Error) => {
        console.error(`answerCallbackQuery failed for query ${query.id}:`, err.message);
      });

      if (
        state.pending?.type === "approval" &&
        state.pending.chatId === chatId
      ) {
        const pending = state.pending;
        state.pending = null;
        clearTimeout(pending.timeoutHandle);
        pending.resolve(query.data ?? "");
      }
    });
  }

  async sendNotification(botId: string, chatId: string, message: string): Promise<void> {
    const state = this.bots.get(botId);
    if (!state) throw new Error(`Bot ${botId} not registered`);
    await state.bot.sendMessage(chatId, message);
  }

  sendApproval(
    botId: string,
    chatId: string,
    question: string,
    options: string[]
  ): Promise<string> {
    const state = this.bots.get(botId);
    if (!state) return Promise.reject(new Error(`Bot ${botId} not registered`));
    if (state.pending) return Promise.reject(new Error(`Bot ${botId} already in flight`));

    return new Promise<string>((resolve, reject) => {
      const timeoutHandle = setTimeout(() => {
        state.pending = null;
        reject(new Error("Request timed out"));
      }, 5 * 60 * 1000);

      state.pending = {
        id: crypto.randomUUID(),
        botId,
        chatId,
        type: "approval",
        options,
        resolve,
        reject,
        timeoutHandle,
      };

      state.bot
        .sendMessage(chatId, question, {
          reply_markup: {
            inline_keyboard: [
              options.map((opt) => ({ text: opt, callback_data: opt })),
            ],
          },
        })
        .catch((err: Error) => {
          if (state.pending) {
            clearTimeout(timeoutHandle);
            state.pending = null;
            reject(err);
          }
        });
    });
  }

  sendPrompt(botId: string, chatId: string, prompt: string): Promise<string> {
    const state = this.bots.get(botId);
    if (!state) return Promise.reject(new Error(`Bot ${botId} not registered`));
    if (state.pending) return Promise.reject(new Error(`Bot ${botId} already in flight`));

    return new Promise<string>((resolve, reject) => {
      const timeoutHandle = setTimeout(() => {
        state.pending = null;
        reject(new Error("Request timed out"));
      }, 5 * 60 * 1000);

      state.pending = {
        id: crypto.randomUUID(),
        botId,
        chatId,
        type: "input",
        resolve,
        reject,
        timeoutHandle,
      };

      state.bot.sendMessage(chatId, prompt).catch((err: Error) => {
        if (state.pending) {
          clearTimeout(timeoutHandle);
          state.pending = null;
          reject(err);
        }
      });
    });
  }

  stopAll(): void {
    for (const state of this.bots.values()) {
      if (state.pending) {
        clearTimeout(state.pending.timeoutHandle);
        state.pending.reject(new Error("Adapter stopped"));
        state.pending = null;
      }
      state.bot.stopPolling();
    }
    this.bots.clear();
  }
}
