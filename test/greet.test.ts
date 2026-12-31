import { describe, it } from "node:test";
import assert from "node:assert";
import { greet } from "../src/index.ts";

describe("greet", () => {
  it('greet("world") returns "Hello, world!"', () => {
    assert.strictEqual(greet("world"), "Hello, world!");
  });

  it('greet("Ada") returns "Hello, Ada!"', () => {
    assert.strictEqual(greet("Ada"), "Hello, Ada!");
  });
});
