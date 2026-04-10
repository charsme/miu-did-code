export interface Bot {
  id: string;
  name: string;
  project_key: string;
  chat_id: string | null;
  created_at: number;
}
