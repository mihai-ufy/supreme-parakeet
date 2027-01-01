import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export interface Message {
  id: string;
  author: string;
  text: string;
  createdAt: string;
  archived: boolean;
}

export interface MessageStore {
  create(author: string, text: string): Message;
  list(): Message[];
  get(id: string): Message | undefined;
  update(id: string, text: string): Message | undefined;
  setArchived(id: string, archived: boolean): Message | undefined;
  delete(id: string): boolean;
  /**
   * Rewrite the persisted file with the current in-memory state.
   * Mutations already persist synchronously; `flush()` makes the
   * final write explicit on shutdown so nothing is left unpersisted.
   * A no-op for in-memory-only stores.
   */
  flush(): void;
}

/** Default persistence file: `data.json` next to this module (in `src/`). */
export function defaultDataFile(): string {
  return join(dirname(fileURLToPath(import.meta.url)), "data.json");
}

function isMessage(value: unknown): value is Message {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === "string" &&
    candidate.id.length > 0 &&
    typeof candidate.author === "string" &&
    typeof candidate.text === "string" &&
    typeof candidate.createdAt === "string" &&
    (candidate.archived === undefined || typeof candidate.archived === "boolean")
  );
}

/**
 * Load persisted messages from `filePath`. A missing, unreadable, or
 * malformed file (or non-message entries in it) yields an empty store
 * rather than crashing startup.
 */
function load(filePath: string): Message[] {
  if (!existsSync(filePath)) {
    return [];
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(filePath, "utf8"));
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) {
    return [];
  }
  return parsed
    .filter(isMessage)
    .map((message) => ({
      id: message.id,
      author: message.author,
      text: message.text,
      createdAt: message.createdAt,
      // Files persisted before the flag existed have no `archived`.
      archived: message.archived ?? false,
    }));
}

/**
 * Create a message store.
 *
 * By default the store persists to `data.json` next to this module
 * (`src/data.json`): saved messages are loaded on creation and the
 * whole list is rewritten on every mutation, so state survives a
 * restart. Pass an explicit path to persist elsewhere, or `null` for
 * an in-memory-only store (e.g. in tests).
 */
export function createStore(filePath: string | null = defaultDataFile()): MessageStore {
  const messages: Message[] = filePath === null ? [] : load(filePath);

  const persist = (): void => {
    if (filePath === null) {
      return;
    }
    writeFileSync(filePath, `${JSON.stringify(messages, null, 2)}\n`, "utf8");
  };

  return {
    create(author: string, text: string): Message {
      const message: Message = {
        id: randomUUID(),
        author,
        text,
        createdAt: new Date().toISOString(),
        archived: false,
      };
      messages.push(message);
      persist();
      return message;
    },

    list(): Message[] {
      return [...messages];
    },

    get(id: string): Message | undefined {
      return messages.find((message) => message.id === id);
    },

    update(id: string, text: string): Message | undefined {
      const message = messages.find((entry) => entry.id === id);
      if (!message) {
        return undefined;
      }
      message.text = text;
      persist();
      return message;
    },

    setArchived(id: string, archived: boolean): Message | undefined {
      const message = messages.find((entry) => entry.id === id);
      if (!message) {
        return undefined;
      }
      message.archived = archived;
      persist();
      return message;
    },

    delete(id: string): boolean {
      const index = messages.findIndex((message) => message.id === id);
      if (index === -1) {
        return false;
      }
      messages.splice(index, 1);
      persist();
      return true;
    },

    flush(): void {
      persist();
    },
  };
}

/** Default shared store (persisted to `src/data.json`), used by the default server instance. */
export const store: MessageStore = createStore();
