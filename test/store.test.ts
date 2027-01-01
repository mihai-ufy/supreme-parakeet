import { describe, it } from "node:test";
import assert from "node:assert";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createStore, defaultDataFile } from "../src/store.ts";

function tempDir(): string {
  return mkdtempSync(join(tmpdir(), "parakeet-store-"));
}

describe("persisted store", () => {
  it("writes mutations to the JSON file and a fresh store loads saved data", () => {
    const dir = tempDir();
    try {
      const file = join(dir, "data.json");
      const first = createStore(file);
      const created = first.create("Ada", "Hello, parakeets!");
      first.create("Grace", "Second message");

      // Written synchronously on each mutation.
      assert.ok(existsSync(file));
      const onDisk = JSON.parse(readFileSync(file, "utf8"));
      assert.strictEqual(onDisk.length, 2);
      assert.strictEqual(onDisk[0].id, created.id);

      // A fresh store on the same file sees exactly what was saved.
      const second = createStore(file);
      assert.deepStrictEqual(second.list(), first.list());
      assert.deepStrictEqual(second.get(created.id), created);

      // Deleting in the fresh store is persisted too.
      assert.strictEqual(second.delete(created.id), true);
      assert.strictEqual(JSON.parse(readFileSync(file, "utf8")).length, 1);
      assert.strictEqual(createStore(file).list().length, 1);
      assert.strictEqual(createStore(file).get(created.id), undefined);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("starts empty when the file does not exist yet", () => {
    const dir = tempDir();
    try {
      const store = createStore(join(dir, "missing.json"));
      assert.deepStrictEqual(store.list(), []);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("starts empty on a malformed or non-array file instead of crashing", () => {
    const dir = tempDir();
    try {
      const bad = join(dir, "bad.json");
      writeFileSync(bad, "{not json", "utf8");
      assert.deepStrictEqual(createStore(bad).list(), []);

      writeFileSync(bad, '{"author":"Ada"}', "utf8");
      assert.deepStrictEqual(createStore(bad).list(), []);

      // Valid entries survive; malformed entries are dropped.
      writeFileSync(
        bad,
        JSON.stringify([
          { id: "1", author: "Ada", text: "kept", createdAt: "2026-01-01T00:00:00.000Z" },
          { id: 2, author: "x", text: "dropped", createdAt: "2026-01-01T00:00:00.000Z" },
        ]),
        "utf8",
      );
      const loaded = createStore(bad).list();
      assert.strictEqual(loaded.length, 1);
      assert.strictEqual(loaded[0].author, "Ada");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("null path keeps the store in-memory only", () => {
    const store = createStore(null);
    store.create("Ada", "not persisted anywhere");
    assert.strictEqual(store.list().length, 1);
  });

  it("defaults to data.json next to src/", () => {
    assert.strictEqual(defaultDataFile().split("/").at(-1), "data.json");
    assert.ok(defaultDataFile().endsWith(join("src", "data.json")));
  });
  it("creates messages with archived:false and setArchived persists it", () => {
    const dir = tempDir();
    try {
      const file = join(dir, "data.json");
      const first = createStore(file);
      const created = first.create("Ada", "Hello, parakeets!");
      assert.strictEqual(created.archived, false);
      assert.strictEqual(first.get(created.id)?.archived, false);

      const archived = first.setArchived(created.id, true);
      assert.strictEqual(archived?.archived, true);
      assert.strictEqual(first.get(created.id)?.archived, true);
      assert.strictEqual(createStore(file).get(created.id)?.archived, true);

      assert.strictEqual(first.setArchived(created.id, false)?.archived, false);
      assert.strictEqual(createStore(file).get(created.id)?.archived, false);
      assert.strictEqual(first.setArchived("no-such-id", true), undefined);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("defaults archived to false for messages persisted before the flag existed", () => {
    const dir = tempDir();
    try {
      const file = join(dir, "data.json");
      writeFileSync(
        file,
        JSON.stringify([
          { id: "1", author: "Ada", text: "legacy", createdAt: "2026-01-01T00:00:00.000Z" },
        ]),
        "utf8",
      );
      assert.strictEqual(createStore(file).get("1")?.archived, false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

});
