import { createServer as createHttpServer } from "node:http";
import type { IncomingMessage, Server, ServerResponse } from "node:http";
import { createStore, store } from "./store.ts";
import type { Message, MessageStore } from "./store.ts";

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

/**
 * Parse a `limit`/`offset` query value. Absent returns `{}`; a
 * non-negative integer string returns `{ value }`; anything else
 * (negative, fractional, non-numeric, empty) returns `{ invalid: true }`.
 */
function parsePaginationValue(
  raw: string | null,
): { value?: number; invalid?: boolean } {
  if (raw === null) {
    return {};
  }
  if (!/^\d+$/.test(raw)) {
    return { invalid: true };
  }
  const value = Number(raw);
  if (!Number.isSafeInteger(value)) {
    return { invalid: true };
  }
  return { value };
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

  if (method === "GET" && pathname === "/ping") {
    sendJson(res, 200, { pong: true });
    return;
  }

  if (method === "GET" && pathname === "/echo") {
    const text = url.searchParams.get("text");
    if (!isNonEmptyString(text)) {
      sendJson(res, 400, { error: "text is required and must be a non-empty string" });
      return;
    }
    sendJson(res, 200, { echo: text });
    return;
  }

  if (method === "GET" && pathname === "/meta") {
    sendJson(res, 200, { service: "supreme-parakeet", version: "1.0.0" });
    return;
  }

  if (method === "GET" && pathname === "/health") {
    sendJson(res, 200, {
      status: "ok",
      count: messages.list().length,
      uptime: process.uptime(),
    });
    return;
  }

  if (pathname === "/messages") {
    if (method === "GET") {
      const limitParam = parsePaginationValue(url.searchParams.get("limit"));
      if (limitParam.invalid) {
        sendJson(res, 400, { error: "limit must be a non-negative integer" });
        return;
      }
      const offsetParam = parsePaginationValue(url.searchParams.get("offset"));
      if (offsetParam.invalid) {
        sendJson(res, 400, { error: "offset must be a non-negative integer" });
        return;
      }
      const afterRaw = url.searchParams.get("after");
      const after =
        afterRaw === null ? null : Date.parse(afterRaw);
      if (afterRaw !== null && Number.isNaN(after)) {
        sendJson(res, 400, { error: "after must be a valid ISO 8601 date" });
        return;
      }
      const beforeRaw = url.searchParams.get("before");
      const before =
        beforeRaw === null ? null : Date.parse(beforeRaw);
      if (beforeRaw !== null && Number.isNaN(before)) {
        sendJson(res, 400, { error: "before must be a valid ISO 8601 date" });
        return;
      }
      const author = url.searchParams.get("author");
      const has = url.searchParams.get("has");
      const hasLower = has === null ? null : has.toLowerCase();
      const all = messages
        .list()
        .filter((message) => {
          if (author !== null && message.author !== author) return false;
          if (hasLower !== null && !message.text.toLowerCase().includes(hasLower))
            return false;
          if (after !== null && !(Date.parse(message.createdAt) > after)) return false;
          if (before !== null && !(Date.parse(message.createdAt) < before)) return false;
          return true;
        });
      if (limitParam.value === undefined && offsetParam.value === undefined) {
        sendJson(res, 200, all);
        return;
      }
      const offset = offsetParam.value ?? 0;
      const page =
        limitParam.value === undefined
          ? all.slice(offset)
          : all.slice(offset, offset + limitParam.value);
      // Keep the bare-array response shape; total count goes in a header.
      res.setHeader("X-Total-Count", String(all.length));
      sendJson(res, 200, page);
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
      if (author.length > 200 || text.length > 200) {
        sendJson(res, 400, {
          error: "author and text must be at most 200 characters",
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
    if (method === "PATCH") {
      let body: unknown;
      try {
        body = await readBody(req);
      } catch {
        sendJson(res, 400, { error: "request body must be valid JSON" });
        return;
      }
      const fields: Record<string, unknown> =
        body !== null && typeof body === "object"
          ? (body as Record<string, unknown>)
          : {};
      // PATCH accepts {"text": "..."} and/or {"archived": boolean};
      // at least one field is required. Validate every present field
      // before mutating anything, so a rejected PATCH changes nothing.
      const hasText = "text" in fields;
      const hasArchived = "archived" in fields;
      if (!hasText && !hasArchived) {
        sendJson(res, 400, {
          error: "text or archived is required",
        });
        return;
      }
      if (hasText && !isNonEmptyString(fields.text)) {
        sendJson(res, 400, {
          error: "text must be a non-empty string",
        });
        return;
      }
      if (hasArchived && typeof fields.archived !== "boolean") {
        sendJson(res, 400, {
          error: "archived must be a boolean",
        });
        return;
      }
      let updated: Message | undefined;
      if (hasText) {
        updated = messages.update(id, fields.text as string);
        if (!updated) {
          sendJson(res, 404, { error: "message not found" });
          return;
        }
      }
      if (hasArchived) {
        updated = messages.setArchived(id, fields.archived as boolean);
        if (!updated) {
          sendJson(res, 404, { error: "message not found" });
          return;
        }
      }
      sendJson(res, 200, updated);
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

/**
 * Shut a listening server down gracefully.
 *
 * Stops accepting new connections, drains idle keep-alive connections
 * (and force-closes stragglers after `drainTimeoutMs` so shutdown
 * cannot hang), flushes the store to its persistence file, and only
 * then resolves. The first call wins: repeated invocations (e.g. a
 * second SIGTERM) return the same promise instead of racing `close()`.
 */
const shutdownPromises = new WeakMap<Server, Promise<void>>();

export function shutdownServer(
  serverToClose: Server,
  messages: MessageStore,
  drainTimeoutMs = 5000,
): Promise<void> {
  if (shutdownPromises.has(serverToClose)) {
    return shutdownPromises.get(serverToClose)!;
  }
  const promise = new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      messages.flush();
      resolve();
    };
    const timer = setTimeout(() => {
      // In-flight requests have had their chance; drop the rest.
      try {
        serverToClose.closeAllConnections();
      } catch {
        // Not listening / already closed: finish() via close callback.
      }
      // If close() never fires, do not hang forever.
      setTimeout(finish, 100).unref?.();
    }, drainTimeoutMs);
    timer.unref?.();
    try {
      serverToClose.closeIdleConnections();
    } catch {
      // Not listening yet: nothing idle to drain.
    }
    serverToClose.close((err) => {
      if (err) {
        // Already closed / not running: still flush before exiting.
        finish();
        return;
      }
      finish();
    });
  });
  shutdownPromises.set(serverToClose, promise);
  return promise;
}

/**
 * Register SIGTERM/SIGINT handlers that gracefully shut `server` down
 * (stop accepting connections, flush `messages`, then exit with
 * `exitCode`) and return the registered handler so callers and tests
 * can invoke it directly or remove it.
 */
export function installShutdownHandlers(
  serverToClose: Server,
  messages: MessageStore,
  exitCode = 0,
  drainTimeoutMs = 5000,
  exit: (code: number) => void = (code) => process.exit(code),
): (signal: NodeJS.Signals) => void {
  let shuttingDown = false;
  const handler = (signal: NodeJS.Signals): void => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    console.log(`Received ${signal}, shutting down gracefully...`);
    shutdownServer(serverToClose, messages, drainTimeoutMs)
      .then(() => exit(exitCode))
      .catch(() => exit(exitCode));
  };
  process.on("SIGTERM", handler);
  process.on("SIGINT", handler);
  return handler;
}
