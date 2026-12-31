import { createServer as createHttpServer } from "node:http";
import type { IncomingMessage, Server, ServerResponse } from "node:http";
import { createStore, store } from "./store.ts";
import type { MessageStore } from "./store.ts";

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.end(body);
}

function readBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: unknown[] = [];
    req.on("data", (chunk: unknown) => {
      chunks.push(chunk);
    });
    req.on("end", () => {
      const raw = Buffer.concat(chunks as Buffer[]).toString("utf8");
      if (!raw) {
        resolve(null);
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error("invalid JSON"));
      }
    });
    req.on("error", reject);
  });
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export async function handleRequest(
  req: IncomingMessage,
  res: ServerResponse,
  messages: MessageStore,
): Promise<void> {
  const url = new URL(req.url ?? "/", "http://localhost");
  let pathname = url.pathname;
  if (pathname.length > 1 && pathname.endsWith("/")) {
    pathname = pathname.slice(0, -1);
  }
  const method = req.method ?? "GET";
  const segments = pathname.split("/").filter(Boolean);

  if (method === "GET" && pathname === "/health") {
    sendJson(res, 200, { status: "ok" });
    return;
  }

  if (pathname === "/messages") {
    if (method === "GET") {
      sendJson(res, 200, messages.list());
      return;
    }
    if (method === "POST") {
      let body: unknown;
      try {
        body = await readBody(req);
      } catch {
        sendJson(res, 400, { error: "request body must be valid JSON" });
        return;
      }
      const { author, text } =
        body !== null && typeof body === "object"
          ? (body as Record<string, unknown>)
          : {};
      if (!isNonEmptyString(author) || !isNonEmptyString(text)) {
        sendJson(res, 400, {
          error: "author and text are required and must be non-empty strings",
        });
        return;
      }
      sendJson(res, 201, messages.create(author, text));
      return;
    }
  }

  if (segments.length === 2 && segments[0] === "messages") {
    const id = decodeURIComponent(segments[1]);
    if (method === "GET") {
      const message = messages.get(id);
      if (!message) {
        sendJson(res, 404, { error: "message not found" });
        return;
      }
      sendJson(res, 200, message);
      return;
    }
    if (method === "DELETE") {
      const message = messages.get(id);
      if (!message || !messages.delete(id)) {
        sendJson(res, 404, { error: "message not found" });
        return;
      }
      sendJson(res, 200, message);
      return;
    }
  }

  sendJson(res, 404, { error: "not found" });
}

/** Create an HTTP server backed by `messages` (a fresh store by default). */
export function createServer(messages: MessageStore = createStore()): Server {
  return createHttpServer((req, res) => {
    handleRequest(req, res, messages).catch(() => {
      if (!res.headersSent) {
        sendJson(res, 500, { error: "internal server error" });
      } else {
        res.end();
      }
    });
  });
}

/** Default server instance (not listening until `.listen()` is called). */
export const server: Server = createServer(store);
