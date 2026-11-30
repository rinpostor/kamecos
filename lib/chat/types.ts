export type ChatMessage = {
  id: string;
  thread_id: string;
  sender_id: string;
  body: string;
  created_at: string;
  sender_name: string | null;
};

export type ChatThread = {
  id: string;
  booking_id: string;
  created_at: string;
  last_message_at: string;
};

export type ChatActionState = {
  status: "idle" | "success" | "error";
  message: string | null;
};

export const initialChatActionState: ChatActionState = {
  status: "idle",
  message: null,
};
