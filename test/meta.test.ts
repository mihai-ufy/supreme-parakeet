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

describe("GET /meta", () => {
  it("returns 200 with service and version", async () => {
    const res = await fetch(`${baseUrl}/meta`);
    assert.strictEqual(res.status, 200);
    assert.deepStrictEqual(await res.json(), {
      service: "supreme-parakeet",
      version: "1.0.0",
    });
  });
});
