export interface ITelegramAdapter {
  /** Start long-polling for a bot. Calls onFirstMessage with the chat_id on the first incoming message. */
  startPolling(botId: string, token: string, onFirstMessage: (chatId: string) => void): void;
  sendNotification(botId: string, chatId: string, message: string): Promise<void>;
  sendApproval(botId: string, chatId: string, question: string, options: string[]): Promise<string>;
  sendPrompt(botId: string, chatId: string, prompt: string): Promise<string>;
  stopAll(): void;
}
