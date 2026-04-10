export interface PendingRequest {
  id: string;
  botId: string;
  chatId: string;
  type: "approval" | "input";
  options?: string[];
  resolve: (value: string) => void;
  reject: (err: Error) => void;
  timeoutHandle: NodeJS.Timeout;
}
