import { randomUUID } from "node:crypto";

export interface Message {
  id: string;
  author: string;
  text: string;
  createdAt: string;
}

export interface MessageStore {
  create(author: string, text: string): Message;
  list(): Message[];
  get(id: string): Message | undefined;
  delete(id: string): boolean;
}

/** Create an independent in-memory message store. */
export function createStore(): MessageStore {
  const messages: Message[] = [];

  return {
    create(author: string, text: string): Message {
      const message: Message = {
        id: randomUUID(),
        author,
        text,
        createdAt: new Date().toISOString(),
      };
      messages.push(message);
      return message;
    },

    list(): Message[] {
      return [...messages];
    },

    get(id: string): Message | undefined {
      return messages.find((message) => message.id === id);
    },

    delete(id: string): boolean {
      const index = messages.findIndex((message) => message.id === id);
      if (index === -1) {
        return false;
      }
      messages.splice(index, 1);
      return true;
    },
  };
}

/** Default shared store, used by the default server instance. */
export const store: MessageStore = createStore();
