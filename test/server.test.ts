import { describe, it, before, after } from "node:test";
import assert from "node:assert";
import { createServer } from "../src/server.ts";
import { createStore } from "../src/store.ts";
import type { Server } from "node:http";

let server: Server;
let baseUrl: string;

before(async () => {
  // In-memory-only store: HTTP tests must not touch src/data.json.
  server = createServer(createStore(null));
  await new Promise<void>((resolve) => {
    server.listen(0, resolve);
  });
  const address = server.address() as { port: number };
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
});

async function postJson(path: string, body: unknown, raw?: string) {
  return fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: raw ?? JSON.stringify(body),
  });
}

describe("Parakeet Messenger API", () => {
  it("GET /health returns 200 JSON", async () => {
    const res = await fetch(`${baseUrl}/health`);
    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.status, "ok");
  });

  it("POST /messages creates a message (201)", async () => {
    const res = await postJson("/messages", { author: "Ada", text: "Hello, parakeets!" });
    assert.strictEqual(res.status, 201);
    const body = await res.json();
    assert.strictEqual(body.author, "Ada");
    assert.strictEqual(body.text, "Hello, parakeets!");
    assert.strictEqual(typeof body.id, "string");
    assert.ok(body.id.length > 0);
  });

  it("GET /messages lists all messages and GET /messages/:id reads one", async () => {
    const created = await (
      await postJson("/messages", { author: "Grace", text: "Second message" })
    ).json();

    const listRes = await fetch(`${baseUrl}/messages`);
    assert.strictEqual(listRes.status, 200);
    const list = await listRes.json();
    assert.ok(Array.isArray(list));
    assert.ok(list.some((m: { id: string }) => m.id === created.id));

    const oneRes = await fetch(`${baseUrl}/messages/${created.id}`);
    assert.strictEqual(oneRes.status, 200);
    const one = await oneRes.json();
    assert.strictEqual(one.id, created.id);
    assert.strictEqual(one.author, "Grace");
    assert.strictEqual(one.text, "Second message");
  });

  it("DELETE /messages/:id deletes, then GET and DELETE return 404", async () => {
    const created = await (
      await postJson("/messages", { author: "Linus", text: "To be deleted" })
    ).json();

    const delRes = await fetch(`${baseUrl}/messages/${created.id}`, { method: "DELETE" });
    assert.strictEqual(delRes.status, 200);

    const getRes = await fetch(`${baseUrl}/messages/${created.id}`);
    assert.strictEqual(getRes.status, 404);

    const delAgain = await fetch(`${baseUrl}/messages/${created.id}`, { method: "DELETE" });
    assert.strictEqual(delAgain.status, 404);
  });

  it("POST /messages returns 400 on invalid input", async () => {
    const invalidBodies: unknown[] = [
      {},
      { author: "Ada" },
      { text: "hi" },
      { author: "", text: "hi" },
      { author: "Ada", text: "" },
      { author: "   ", text: "hi" },
      { author: "Ada", text: "   " },
      { author: 42, text: "hi" },
      { author: "Ada", text: null },
    ];
    for (const body of invalidBodies) {
      const res = await postJson("/messages", body);
      assert.strictEqual(res.status, 400, `expected 400 for ${JSON.stringify(body)}`);
    }

    const badJson = await postJson("/messages", null, "{not json");
    assert.strictEqual(badJson.status, 400);
  });

  it("GET and DELETE /messages/:id return 404 for unknown ids", async () => {
    assert.strictEqual((await fetch(`${baseUrl}/messages/unknown-id`)).status, 404);
    assert.strictEqual(
      (await fetch(`${baseUrl}/messages/unknown-id`, { method: "DELETE" })).status,
      404,
    );
  });

  it("unknown routes return 404", async () => {
    assert.strictEqual((await fetch(`${baseUrl}/nope`)).status, 404);
  });
});
