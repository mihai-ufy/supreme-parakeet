import { describe, it } from "node:test";
import assert from "node:assert";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer, installShutdownHandlers, shutdownServer } from "../src/server.ts";
import { createStore } from "../src/store.ts";
import type { Server } from "node:http";

function listen(server: Server): Promise<{ port: number }> {
  return new Promise((resolve) => {
    server.listen(0, () => resolve(server.address() as { port: number }));
  });
}

describe("graceful shutdown", () => {
  it("shutdownServer stops accepting connections and flushes the persisted store", async () => {
    const dir = mkdtempSync(join(tmpdir(), "parakeet-shutdown-"));
    try {
      const file = join(dir, "data.json");
      const messages = createStore(file);
      const server = createServer(messages);
      const { port } = await listen(server);
      const base = `http://127.0.0.1:${port}`;

      const created = await (
        await fetch(`${base}/messages`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ author: "Ada", text: "before shutdown" }),
        })
      ).json();
      assert.strictEqual(created.author, "Ada");
      assert.strictEqual((await fetch(`${base}/health`)).status, 200);

      await shutdownServer(server, messages);

      // Listening socket is closed: new connections are refused.
      await assert.rejects(() => fetch(`${base}/health`));

      // The file on disk holds the message (flush on shutdown, and a
      // fresh store on the same file sees it).
      const onDisk = JSON.parse(readFileSync(file, "utf8"));
      assert.strictEqual(onDisk.length, 1);
      assert.strictEqual(onDisk[0].id, created.id);
      assert.strictEqual(createStore(file).list().length, 1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("shutdownServer is idempotent: a second call returns the same promise", async () => {
    const messages = createStore(null);
    const server = createServer(messages);
    await listen(server);
    const first = shutdownServer(server, messages);
    const second = shutdownServer(server, messages);
    assert.strictEqual(first, second);
    await first;
  });

  it("shutdownServer flushes even when the server was never started", async () => {
    const dir = mkdtempSync(join(tmpdir(), "parakeet-shutdown-"));
    try {
      const file = join(dir, "data.json");
      const messages = createStore(file);
      messages.create("Grace", "never served");
      const server = createServer(messages);
      // Not listening: close() reports an error, shutdown must still flush.
      await shutdownServer(server, messages);
      assert.strictEqual(JSON.parse(readFileSync(file, "utf8")).length, 1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("installShutdownHandlers wires SIGTERM/SIGINT to shutdown + exit", async () => {
    const messages = createStore(null);
    const server = createServer(messages);
    const { port } = await listen(server);

    const exits: number[] = [];
    const handler = installShutdownHandlers(server, messages, 0, 5000, (code) => {
      exits.push(code);
    });
    try {
      // Invoking the handler directly exercises the same path a signal
      // would, without killing the test process.
      handler("SIGTERM");
      assert.deepStrictEqual(exits, []);
      await new Promise<void>((resolve) => setTimeout(resolve, 50));
      assert.deepStrictEqual(exits, [0]);
      await assert.rejects(() => fetch(`http://127.0.0.1:${port}/health`));

      // A second signal is ignored once shutting down.
      handler("SIGINT");
      await new Promise<void>((resolve) => setTimeout(resolve, 20));
      assert.deepStrictEqual(exits, [0]);
    } finally {
      process.removeListener("SIGTERM", handler);
      process.removeListener("SIGINT", handler);
    }
  });
});
