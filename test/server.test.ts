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

async function patchJson(path: string, body: unknown) {
  return fetch(`${baseUrl}${path}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("Parakeet Messenger API", () => {
  it("GET /health returns 200 JSON", async () => {
    const res = await fetch(`${baseUrl}/health`);
    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.status, "ok");
  });

  it("GET /ping returns 200 { pong: true }", async () => {
    const res = await fetch(`${baseUrl}/ping`);
    assert.strictEqual(res.status, 200);
    assert.deepStrictEqual(await res.json(), { pong: true });
  });

  it("GET /echo returns 200 with the echo value", async () => {
    const res = await fetch(`${baseUrl}/echo?text=hello%20world`);
    assert.strictEqual(res.status, 200);
    assert.deepStrictEqual(await res.json(), { echo: "hello world" });
  });

  it("GET /echo returns 400 when text is missing", async () => {
    const res = await fetch(`${baseUrl}/echo`);
    assert.strictEqual(res.status, 400);
    assert.strictEqual(typeof (await res.json()).error, "string");
  });

  it("GET /echo returns 400 when text is empty or whitespace-only", async () => {
    for (const query of ["text=", "text=%20%20"]) {
      const res = await fetch(`${baseUrl}/echo?${query}`);
      assert.strictEqual(res.status, 400, `expected 400 for ?${query}`);
      assert.strictEqual(typeof (await res.json()).error, "string");
    }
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

  it("GET /messages paginates with ?limit= and ?offset= and reports X-Total-Count", async () => {
    // The suite shares one store, so earlier tests may have added
    // messages: measure the baseline instead of assuming an empty store.
    const baseline: unknown[] = await (await fetch(`${baseUrl}/messages`)).json();
    const total = baseline.length + 5;

    const created: { id: string }[] = [];
    for (let i = 0; i < 5; i++) {
      const res = await postJson("/messages", { author: `Pager${i}`, text: `page ${i}` });
      assert.strictEqual(res.status, 201);
      created.push(await res.json());
    }

    const firstPage = await fetch(`${baseUrl}/messages?limit=2&offset=${baseline.length}`);
    assert.strictEqual(firstPage.status, 200);
    // Total count is the store-wide count, not the page size.
    assert.strictEqual(firstPage.headers.get("x-total-count"), String(total));
    const first = await firstPage.json();
    assert.ok(Array.isArray(first));
    assert.strictEqual(first.length, 2);
    assert.strictEqual(first[0].id, created[0].id);
    assert.strictEqual(first[1].id, created[1].id);

    const secondPage = await fetch(`${baseUrl}/messages?limit=2&offset=${baseline.length + 2}`);
    const second = await secondPage.json();
    assert.strictEqual(second.length, 2);
    assert.strictEqual(second[0].id, created[2].id);

    // limit alone starts at the beginning; offset alone skips.
    const limitOnly = await (
      await fetch(`${baseUrl}/messages?limit=1&offset=${baseline.length}`)
    ).json();
    assert.strictEqual(limitOnly.length, 1);
    assert.strictEqual(limitOnly[0].id, created[0].id);

    const offsetOnlyRes = await fetch(`${baseUrl}/messages?offset=${baseline.length + 4}`);
    assert.strictEqual(offsetOnlyRes.headers.get("x-total-count"), String(total));
    const offsetOnly = await offsetOnlyRes.json();
    assert.strictEqual(offsetOnly.length, 1);
    assert.strictEqual(offsetOnly[0].id, created[4].id);

    // offset past the end is an empty page, not an error.
    const pastEnd = await fetch(`${baseUrl}/messages?offset=${total + 10}`);
    assert.strictEqual(pastEnd.status, 200);
    assert.strictEqual(pastEnd.headers.get("x-total-count"), String(total));
    assert.deepStrictEqual(await pastEnd.json(), []);

    // No params keeps the unpaginated bare-array response.
    const plainRes = await fetch(`${baseUrl}/messages`);
    assert.strictEqual(plainRes.status, 200);
    assert.ok(Array.isArray(await plainRes.json()));
  });

  it("GET /messages returns 400 for invalid limit and offset", async () => {
    const invalidQueries = [
      "limit=-1",
      "limit=1.5",
      "limit=abc",
      "limit=",
      "offset=-1",
      "offset=2.5",
      "offset=xyz",
      "offset=",
      "limit=2&offset=-1",
    ];
    for (const query of invalidQueries) {
      const res = await fetch(`${baseUrl}/messages?${query}`);
      assert.strictEqual(res.status, 400, `expected 400 for ?${query}`);
      const body = await res.json();
      assert.strictEqual(typeof body.error, "string");
    }
  });

  it("GET /health reports the stored message count and process uptime", async () => {
    const res = await fetch(`${baseUrl}/health`);
    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.status, "ok");
    assert.strictEqual(typeof body.count, "number");
    assert.strictEqual(typeof body.uptime, "number");
    assert.ok(body.uptime >= 0);
    const list = await (await fetch(`${baseUrl}/messages`)).json();
    assert.strictEqual(body.count, list.length);
  });

  it("GET /messages?author= returns only that author's messages", async () => {
    const author = "AuthorFilterAlice";
    const other = "AuthorFilterBob";
    const first = await (await postJson("/messages", { author, text: "alice one" })).json();
    await postJson("/messages", { author: other, text: "bob interleaved" });
    const second = await (await postJson("/messages", { author, text: "alice two" })).json();

    const res = await fetch(`${baseUrl}/messages?author=${author}`);
    assert.strictEqual(res.status, 200);
    const list = await res.json();
    assert.strictEqual(list.length, 2);
    assert.deepStrictEqual(list.map((m: { id: string }) => m.id), [first.id, second.id]);
    assert.ok(list.every((m: { author: string }) => m.author === author));
  });

  it("GET /messages?author= for an unknown author returns an empty list", async () => {
    const res = await fetch(`${baseUrl}/messages?author=NoSuchAuthor-xyz`);
    assert.strictEqual(res.status, 200);
    assert.deepStrictEqual(await res.json(), []);

    const paged = await fetch(`${baseUrl}/messages?author=NoSuchAuthor-xyz&limit=2`);
    assert.strictEqual(paged.status, 200);
    assert.strictEqual(paged.headers.get("x-total-count"), "0");
    assert.deepStrictEqual(await paged.json(), []);
  });

  it("GET /messages?author= paginates over the filtered set", async () => {
    const author = "AuthorFilterCarol";
    const created: { id: string }[] = [];
    for (let i = 0; i < 3; i++) {
      const res = await postJson("/messages", { author, text: `carol ${i}` });
      assert.strictEqual(res.status, 201);
      created.push(await res.json());
      // Interleave another author's message; it must not affect the filtered count.
      await postJson("/messages", { author: "AuthorFilterDave", text: `dave ${i}` });
    }

    const firstPage = await fetch(`${baseUrl}/messages?author=${author}&limit=2&offset=0`);
    assert.strictEqual(firstPage.status, 200);
    assert.strictEqual(firstPage.headers.get("x-total-count"), "3");
    const first = await firstPage.json();
    assert.strictEqual(first.length, 2);
    assert.deepStrictEqual(first.map((m: { id: string }) => m.id), [
      created[0].id,
      created[1].id,
    ]);

    const secondPage = await fetch(`${baseUrl}/messages?author=${author}&limit=2&offset=2`);
    assert.strictEqual(secondPage.headers.get("x-total-count"), "3");
    const second = await secondPage.json();
    assert.strictEqual(second.length, 1);
    assert.strictEqual(second[0].id, created[2].id);
  });

  it("POST /messages returns 400 when author exceeds 200 characters and 201 at exactly 200", async () => {
    const over = await postJson("/messages", { author: "a".repeat(201), text: "hi" });
    assert.strictEqual(over.status, 400);
    assert.strictEqual(typeof (await over.json()).error, "string");

    const atLimit = await postJson("/messages", { author: "a".repeat(200), text: "hi" });
    assert.strictEqual(atLimit.status, 201);
    const body = await atLimit.json();
    assert.strictEqual(body.author, "a".repeat(200));
    assert.strictEqual(body.text, "hi");
  });

  it("POST /messages returns 400 when text exceeds 200 characters and 201 at exactly 200", async () => {
    const over = await postJson("/messages", { author: "Ada", text: "b".repeat(201) });
    assert.strictEqual(over.status, 400);
    assert.strictEqual(typeof (await over.json()).error, "string");

    const atLimit = await postJson("/messages", { author: "Ada", text: "b".repeat(200) });
    assert.strictEqual(atLimit.status, 201);
    const body = await atLimit.json();
    assert.strictEqual(body.author, "Ada");
    assert.strictEqual(body.text, "b".repeat(200));
  });

  it("unknown routes return 404", async () => {
    assert.strictEqual((await fetch(`${baseUrl}/nope`)).status, 404);
  });

  it("PATCH /messages/:id updates text and preserves id, author and createdAt", async () => {
    const created = await (
      await postJson("/messages", { author: "Ada", text: "Before edit" })
    ).json();

    const res = await patchJson(`/messages/${created.id}`, { text: "After edit" });
    assert.strictEqual(res.status, 200);
    const updated = await res.json();
    assert.strictEqual(updated.id, created.id);
    assert.strictEqual(updated.author, created.author);
    assert.strictEqual(updated.createdAt, created.createdAt);
    assert.strictEqual(updated.text, "After edit");

    // The change is visible via GET.
    const getRes = await fetch(`${baseUrl}/messages/${created.id}`);
    assert.strictEqual(getRes.status, 200);
    assert.strictEqual((await getRes.json()).text, "After edit");
  });

  it("PATCH /messages/:id returns 400 for missing, empty and non-string text", async () => {
    const created = await (
      await postJson("/messages", { author: "Ada", text: "Unchanged" })
    ).json();

    const invalidBodies: unknown[] = [
      {},
      { author: "Ada" },
      { text: "" },
      { text: "   " },
      { text: 42 },
      { text: null },
      { text: ["hi"] },
      { text: true },
    ];
    for (const body of invalidBodies) {
      const res = await patchJson(`/messages/${created.id}`, body);
      assert.strictEqual(res.status, 400, `expected 400 for ${JSON.stringify(body)}`);
    }

    // A rejected PATCH leaves the stored message untouched.
    const getRes = await fetch(`${baseUrl}/messages/${created.id}`);
    assert.strictEqual((await getRes.json()).text, "Unchanged");
  });

  it("PATCH /messages/:id returns 404 for an unknown id", async () => {
    const res = await patchJson("/messages/unknown-id", { text: "Nope" });
    assert.strictEqual(res.status, 404);
  });

  it("GET /ping and GET /messages/:id still work after PATCH", async () => {
    const ping = await fetch(`${baseUrl}/ping`);
    assert.strictEqual(ping.status, 200);
    assert.deepStrictEqual(await ping.json(), { pong: true });

    const created = await (
      await postJson("/messages", { author: "Grace", text: "Still readable" })
    ).json();
    const one = await fetch(`${baseUrl}/messages/${created.id}`);
    assert.strictEqual(one.status, 200);
    assert.strictEqual((await one.json()).text, "Still readable");
  });
  it("PATCH /messages/:id sets archived and preserves id, author, text and createdAt", async () => {
    const created = await (
      await postJson("/messages", { author: "Ada", text: "Archive me" })
    ).json();
    assert.strictEqual(created.archived, false);

    const res = await patchJson(`/messages/${created.id}`, { archived: true });
    assert.strictEqual(res.status, 200);
    const updated = await res.json();
    assert.strictEqual(updated.id, created.id);
    assert.strictEqual(updated.author, created.author);
    assert.strictEqual(updated.text, created.text);
    assert.strictEqual(updated.createdAt, created.createdAt);
    assert.strictEqual(updated.archived, true);

    // The change is visible via GET and can be toggled back.
    const getRes = await fetch(`${baseUrl}/messages/${created.id}`);
    assert.strictEqual((await getRes.json()).archived, true);

    const unarchived = await patchJson(`/messages/${created.id}`, { archived: false });
    assert.strictEqual(unarchived.status, 200);
    assert.strictEqual((await unarchived.json()).archived, false);
  });

  it("PATCH /messages/:id returns 400 for non-boolean archived and changes nothing", async () => {
    const created = await (
      await postJson("/messages", { author: "Ada", text: "Unchanged" })
    ).json();

    const invalidBodies: unknown[] = [
      { archived: "true" },
      { archived: 1 },
      { archived: 0 },
      { archived: null },
      { archived: {} },
      { archived: [] },
      { text: "New text", archived: "yes" },
    ];
    for (const body of invalidBodies) {
      const res = await patchJson(`/messages/${created.id}`, body);
      assert.strictEqual(res.status, 400, `expected 400 for ${JSON.stringify(body)}`);
    }

    const one = await (await fetch(`${baseUrl}/messages/${created.id}`)).json();
    assert.strictEqual(one.text, "Unchanged");
    assert.strictEqual(one.archived, false);
  });

  it("PATCH /messages/:id returns 404 for an unknown id when setting archived", async () => {
    const res = await patchJson("/messages/unknown-id", { archived: true });
    assert.strictEqual(res.status, 404);
  });

  it("PATCH /messages/:id can update text and archived together", async () => {
    const created = await (
      await postJson("/messages", { author: "Ada", text: "Before" })
    ).json();

    const res = await patchJson(`/messages/${created.id}`, {
      text: "After",
      archived: true,
    });
    assert.strictEqual(res.status, 200);
    const updated = await res.json();
    assert.strictEqual(updated.text, "After");
    assert.strictEqual(updated.archived, true);
    assert.strictEqual(updated.id, created.id);
    assert.strictEqual(updated.author, created.author);
  });


  const sleep = (ms: number) =>
    new Promise<void>((resolve) => setTimeout(resolve, ms));

  it("GET /messages?has= matches text case-insensitively", async () => {
    const author = "HasFilterAlice";
    const match = await (
      await postJson("/messages", { author, text: "a ZebraQuokka sighting" })
    ).json();
    await postJson("/messages", { author, text: "completely unrelated note" });
    await postJson("/messages", {
      author: "HasFilterBob",
      text: "nothing about animals here",
    });

    for (const query of ["has=zebraquokka", "has=ZEBRAQUOKKA", "has=ZebraQuokka"]) {
      const res = await fetch(`${baseUrl}/messages?${query}`);
      assert.strictEqual(res.status, 200);
      const list = await res.json();
      assert.strictEqual(list.length, 1, `expected 1 match for ?${query}`);
      assert.strictEqual(list[0].id, match.id);
    }
  });

  it("GET /messages combines ?author= and ?has= with AND", async () => {
    const author = "AuthorHasAlice";
    const match = await (
      await postJson("/messages", { author, text: "needlepoint session" })
    ).json();
    await postJson("/messages", { author, text: "haystack only" });
    await postJson("/messages", {
      author: "AuthorHasBob",
      text: "needlepoint by someone else",
    });

    const res = await fetch(
      `${baseUrl}/messages?author=${author}&has=NEEDLEPOINT`,
    );
    assert.strictEqual(res.status, 200);
    const list = await res.json();
    assert.strictEqual(list.length, 1);
    assert.strictEqual(list[0].id, match.id);
  });

  it("GET /messages?after= returns only messages created strictly after the instant", async () => {
    const created = await (
      await postJson("/messages", {
        author: "AfterFilterAlice",
        text: "after boundary probe",
      })
    ).json();

    // 1ms before its createdAt: the message is strictly after, so included.
    const justBefore = new Date(Date.parse(created.createdAt) - 1).toISOString();
    const included = await (
      await fetch(`${baseUrl}/messages?after=${encodeURIComponent(justBefore)}`)
    ).json();
    assert.ok(included.some((m: { id: string }) => m.id === created.id));

    // A far-past instant includes it; a far-future instant excludes it.
    const past = await (
      await fetch(`${baseUrl}/messages?after=2000-01-01T00:00:00.000Z`)
    ).json();
    assert.ok(past.some((m: { id: string }) => m.id === created.id));
    const future = await (
      await fetch(`${baseUrl}/messages?after=2100-01-01T00:00:00.000Z`)
    ).json();
    assert.ok(!future.some((m: { id: string }) => m.id === created.id));
  });

  it("GET /messages?before= returns only messages created strictly before the instant", async () => {
    const created = await (
      await postJson("/messages", {
        author: "BeforeFilterAlice",
        text: "before boundary probe",
      })
    ).json();

    // 1ms after its createdAt: the message is strictly before, so included.
    const justAfter = new Date(Date.parse(created.createdAt) + 1).toISOString();
    const included = await (
      await fetch(`${baseUrl}/messages?before=${encodeURIComponent(justAfter)}`)
    ).json();
    assert.ok(included.some((m: { id: string }) => m.id === created.id));

    const past = await (
      await fetch(`${baseUrl}/messages?before=2000-01-01T00:00:00.000Z`)
    ).json();
    assert.ok(!past.some((m: { id: string }) => m.id === created.id));
    const future = await (
      await fetch(`${baseUrl}/messages?before=2100-01-01T00:00:00.000Z`)
    ).json();
    assert.ok(future.some((m: { id: string }) => m.id === created.id));
  });

  it("GET /messages?after= and ?before= together form an exclusive range", async () => {
    const author = "RangeFilterAlice";
    const first = await (
      await postJson("/messages", { author, text: "range first" })
    ).json();
    await sleep(5);
    const middle = await (
      await postJson("/messages", { author, text: "range middle" })
    ).json();
    await sleep(5);
    const last = await (
      await postJson("/messages", { author, text: "range last" })
    ).json();

    const res = await fetch(
      `${baseUrl}/messages?author=${author}&after=${encodeURIComponent(first.createdAt)}&before=${encodeURIComponent(last.createdAt)}`,
    );
    assert.strictEqual(res.status, 200);
    const list = await res.json();
    assert.deepStrictEqual(
      list.map((m: { id: string }) => m.id),
      [middle.id],
    );
  });

  it("GET /messages excludes a message exactly at the after/before boundary", async () => {
    const created = await (
      await postJson("/messages", {
        author: "BoundaryFilterAlice",
        text: "boundary probe",
      })
    ).json();

    const afterRes = await fetch(
      `${baseUrl}/messages?after=${encodeURIComponent(created.createdAt)}`,
    );
    const afterList = await afterRes.json();
    assert.ok(!afterList.some((m: { id: string }) => m.id === created.id));

    const beforeRes = await fetch(
      `${baseUrl}/messages?before=${encodeURIComponent(created.createdAt)}`,
    );
    const beforeList = await beforeRes.json();
    assert.ok(!beforeList.some((m: { id: string }) => m.id === created.id));
  });

  it("GET /messages returns 400 for malformed after and before", async () => {
    for (const query of [
      "after=not-a-date",
      "after=",
      "after=2027-13-45T99:99:99Z",
      "before=not-a-date",
      "before=",
      "after=2020-01-01&before=bogus",
    ]) {
      const res = await fetch(`${baseUrl}/messages?${query}`);
      assert.strictEqual(res.status, 400, `expected 400 for ?${query}`);
      const body = await res.json();
      assert.strictEqual(typeof body.error, "string");
    }
  });

  it("GET /messages paginates over a filtered set with X-Total-Count", async () => {
    const author = "FilteredPagerAlice";
    const created: { id: string }[] = [];
    for (let i = 0; i < 3; i++) {
      const res = await postJson("/messages", {
        author,
        text: `quartzite marker ${i}`,
      });
      assert.strictEqual(res.status, 201);
      created.push(await res.json());
      await postJson("/messages", {
        author: "FilteredPagerBob",
        text: `quartzite marker other ${i}`,
      });
    }

    const firstPage = await fetch(
      `${baseUrl}/messages?author=${author}&has=QUARTZITE&limit=2&offset=0`,
    );
    assert.strictEqual(firstPage.status, 200);
    assert.strictEqual(firstPage.headers.get("x-total-count"), "3");
    const first = await firstPage.json();
    assert.strictEqual(first.length, 2);
    assert.deepStrictEqual(
      first.map((m: { id: string }) => m.id),
      [created[0].id, created[1].id],
    );

    const secondPage = await fetch(
      `${baseUrl}/messages?author=${author}&has=quartzite&limit=2&offset=2`,
    );
    assert.strictEqual(secondPage.headers.get("x-total-count"), "3");
    const second = await secondPage.json();
    assert.strictEqual(second.length, 1);
    assert.strictEqual(second[0].id, created[2].id);
  });

  // --- ?since= / ?until= / ?keyword= ---
  it("GET /messages?since= returns only messages created strictly after the instant", async () => {
    const created = await (
      await postJson("/messages", {
        author: "SinceFilterAlice",
        text: "since boundary probe",
      })
    ).json();

    const justBefore = new Date(Date.parse(created.createdAt) - 1).toISOString();
    const included = await (
      await fetch(`${baseUrl}/messages?since=${encodeURIComponent(justBefore)}`)
    ).json();
    assert.ok(included.some((m: { id: string }) => m.id === created.id));

    const past = await (
      await fetch(`${baseUrl}/messages?since=2000-01-01T00:00:00.000Z`)
    ).json();
    assert.ok(past.some((m: { id: string }) => m.id === created.id));
    const future = await (
      await fetch(`${baseUrl}/messages?since=2100-01-01T00:00:00.000Z`)
    ).json();
    assert.ok(!future.some((m: { id: string }) => m.id === created.id));
  });

  it("GET /messages?until= returns only messages created strictly before the instant", async () => {
    const created = await (
      await postJson("/messages", {
        author: "UntilFilterAlice",
        text: "until boundary probe",
      })
    ).json();

    const justAfter = new Date(Date.parse(created.createdAt) + 1).toISOString();
    const included = await (
      await fetch(`${baseUrl}/messages?until=${encodeURIComponent(justAfter)}`)
    ).json();
    assert.ok(included.some((m: { id: string }) => m.id === created.id));

    const past = await (
      await fetch(`${baseUrl}/messages?until=2000-01-01T00:00:00.000Z`)
    ).json();
    assert.ok(!past.some((m: { id: string }) => m.id === created.id));
    const future = await (
      await fetch(`${baseUrl}/messages?until=2100-01-01T00:00:00.000Z`)
    ).json();
    assert.ok(future.some((m: { id: string }) => m.id === created.id));
  });

  it("GET /messages?keyword= matches text case-insensitively as a substring", async () => {
    const match = await (
      await postJson("/messages", {
        author: "KeywordFilterAlice",
        text: "a LuminescentQuokka sighting",
      })
    ).json();
    // Decoy: same term in the author name only — keyword matches text, not author.
    await postJson("/messages", {
      author: "LuminescentQuokka",
      text: "completely unrelated note",
    });
    await postJson("/messages", {
      author: "KeywordFilterBob",
      text: "nothing about animals here",
    });

    for (const query of [
      "keyword=luminescentquokka",
      "keyword=LUMINESCENTQUOKKA",
      "keyword=LuminescentQuokka",
      // Substring: a fragment of the word, in different casing.
      "keyword=MINESCENT",
    ]) {
      const res = await fetch(`${baseUrl}/messages?${query}`);
      assert.strictEqual(res.status, 200);
      const list = await res.json();
      assert.strictEqual(list.length, 1, `expected 1 match for ?${query}`);
      assert.strictEqual(list[0].id, match.id);
    }

    // A term present in no text returns empty.
    const none = await (
      await fetch(`${baseUrl}/messages?keyword=zzzzno-such-keyword-zzzz`)
    ).json();
    assert.deepStrictEqual(none, []);
  });

  it("GET /messages?since= and ?until= together form an exclusive range", async () => {
    const author = "SinceUntilRangeAlice";
    const first = await (
      await postJson("/messages", { author, text: "since-until first" })
    ).json();
    await sleep(5);
    const middle = await (
      await postJson("/messages", { author, text: "since-until middle" })
    ).json();
    await sleep(5);
    const last = await (
      await postJson("/messages", { author, text: "since-until last" })
    ).json();

    const res = await fetch(
      `${baseUrl}/messages?author=${author}&since=${encodeURIComponent(first.createdAt)}&until=${encodeURIComponent(last.createdAt)}`,
    );
    assert.strictEqual(res.status, 200);
    const list = await res.json();
    assert.deepStrictEqual(
      list.map((m: { id: string }) => m.id),
      [middle.id],
    );
  });

  it("GET /messages combines ?since= with ?keyword= with AND", async () => {
    const author = "SinceKeywordAlice";
    const earlier = await (
      await postJson("/messages", {
        author,
        text: "glowstone beacon earlier",
      })
    ).json();
    await sleep(5);
    const hit = await (
      await postJson("/messages", {
        author,
        text: "glowstone beacon later",
      })
    ).json();

    // Both match the keyword on their own.
    const byKeyword = await (
      await fetch(`${baseUrl}/messages?author=${author}&keyword=GLOWSTONE`)
    ).json();
    assert.deepStrictEqual(
      byKeyword.map((m: { id: string }) => m.id),
      [earlier.id, hit.id],
    );

    // since=earlier.createdAt excludes the earlier one (strict) but keeps hit.
    const afterEarlier = await (
      await fetch(
        `${baseUrl}/messages?author=${author}&since=${encodeURIComponent(earlier.createdAt)}&keyword=glowstone`,
      )
    ).json();
    assert.deepStrictEqual(
      afterEarlier.map((m: { id: string }) => m.id),
      [hit.id],
    );

    // since=hit.createdAt excludes hit too; a non-keyword message that
    // would pass the date bound must still be excluded by keyword.
    const atHit = await (
      await fetch(
        `${baseUrl}/messages?since=${encodeURIComponent(hit.createdAt)}&keyword=glowstone`,
      )
    ).json();
    assert.ok(!atHit.some((m: { id: string }) => m.id === hit.id));
  });

  it("GET /messages combines ?until= with ?keyword= with AND", async () => {
    const hit = await (
      await postJson("/messages", {
        author: "UntilKeywordAlice",
        text: "starlight lantern lit",
      })
    ).json();
    await postJson("/messages", {
      author: "UntilKeywordBob",
      text: "starlight lantern by someone else",
    });
    await postJson("/messages", {
      author: "UntilKeywordAlice",
      text: "unrelated night note",
    });

    // Bound 1ms after hit includes it; bound at hit excludes it.
    const justAfter = new Date(Date.parse(hit.createdAt) + 1).toISOString();
    const included = await (
      await fetch(
        `${baseUrl}/messages?until=${encodeURIComponent(justAfter)}&keyword=STARLIGHT`,
      )
    ).json();
    assert.ok(included.some((m: { id: string }) => m.id === hit.id));
    const excluded = await (
      await fetch(
        `${baseUrl}/messages?until=${encodeURIComponent(hit.createdAt)}&keyword=starlight`,
      )
    ).json();
    assert.ok(!excluded.some((m: { id: string }) => m.id === hit.id));
    // With an author filter too, the other author's match drops out.
    const byAuthor = await (
      await fetch(
        `${baseUrl}/messages?author=UntilKeywordAlice&until=${encodeURIComponent(justAfter)}&keyword=starlight`,
      )
    ).json();
    assert.deepStrictEqual(
      byAuthor.map((m: { id: string }) => m.id),
      [hit.id],
    );
  });

  it("GET /messages combines ?since=, ?until= and ?keyword= together", async () => {
    const author = "AllThreeAlice";
    const first = await (
      await postJson("/messages", { author, text: "crimsonfalcon first" })
    ).json();
    await sleep(5);
    const middle = await (
      await postJson("/messages", { author, text: "crimsonfalcon middle" })
    ).json();
    await sleep(5);
    const last = await (
      await postJson("/messages", { author, text: "crimsonfalcon last" })
    ).json();
    // Outside the date range but matching keyword, and inside but no keyword.
    await postJson("/messages", {
      author: "AllThreeBob",
      text: "crimsonfalcon outsider",
    });

    const res = await fetch(
      `${baseUrl}/messages?author=${author}&since=${encodeURIComponent(first.createdAt)}&until=${encodeURIComponent(last.createdAt)}&keyword=CRIMSONFALCON`,
    );
    assert.strictEqual(res.status, 200);
    const list = await res.json();
    assert.deepStrictEqual(
      list.map((m: { id: string }) => m.id),
      [middle.id],
    );
  });

  it("GET /messages excludes a message exactly at the since/until boundary", async () => {
    const created = await (
      await postJson("/messages", {
        author: "SinceUntilBoundaryAlice",
        text: "since-until boundary probe",
      })
    ).json();

    const sinceRes = await fetch(
      `${baseUrl}/messages?since=${encodeURIComponent(created.createdAt)}`,
    );
    const sinceList = await sinceRes.json();
    assert.ok(!sinceList.some((m: { id: string }) => m.id === created.id));

    const untilRes = await fetch(
      `${baseUrl}/messages?until=${encodeURIComponent(created.createdAt)}`,
    );
    const untilList = await untilRes.json();
    assert.ok(!untilList.some((m: { id: string }) => m.id === created.id));

    // 1ms before/after the bound includes it.
    const justBefore = new Date(Date.parse(created.createdAt) - 1).toISOString();
    const justAfter = new Date(Date.parse(created.createdAt) + 1).toISOString();
    const sinceIncluded = await (
      await fetch(`${baseUrl}/messages?since=${encodeURIComponent(justBefore)}`)
    ).json();
    assert.ok(sinceIncluded.some((m: { id: string }) => m.id === created.id));
    const untilIncluded = await (
      await fetch(`${baseUrl}/messages?until=${encodeURIComponent(justAfter)}`)
    ).json();
    assert.ok(untilIncluded.some((m: { id: string }) => m.id === created.id));
  });

  it("GET /messages returns 400 for malformed since and until", async () => {
    for (const query of [
      "since=not-a-date",
      "since=",
      "since=2027-13-45T99:99:99Z",
      "until=not-a-date",
      "until=",
      "until=2027-13-45T99:99:99Z",
      "since=2020-01-01&until=bogus",
      "since=bogus&until=2020-01-01",
      "since=not-a-date&keyword=anything",
    ]) {
      const res = await fetch(`${baseUrl}/messages?${query}`);
      assert.strictEqual(res.status, 400, `expected 400 for ?${query}`);
      const body = await res.json();
      assert.strictEqual(typeof body.error, "string");
    }
  });

  it("GET /messages paginates over a keyword-filtered set with X-Total-Count", async () => {
    const author = "KeywordPagerAlice";
    const created: { id: string }[] = [];
    for (let i = 0; i < 3; i++) {
      const res = await postJson("/messages", {
        author,
        text: `moonquartz marker ${i}`,
      });
      assert.strictEqual(res.status, 201);
      created.push(await res.json());
      await postJson("/messages", {
        author: "KeywordPagerBob",
        text: `moonquartz marker other ${i}`,
      });
    }

    const firstPage = await fetch(
      `${baseUrl}/messages?author=${author}&keyword=MOONQUARTZ&limit=2&offset=0`,
    );
    assert.strictEqual(firstPage.status, 200);
    assert.strictEqual(firstPage.headers.get("x-total-count"), "3");
    const first = await firstPage.json();
    assert.strictEqual(first.length, 2);
    assert.deepStrictEqual(
      first.map((m: { id: string }) => m.id),
      [created[0].id, created[1].id],
    );

    const secondPage = await fetch(
      `${baseUrl}/messages?author=${author}&keyword=moonquartz&limit=2&offset=2`,
    );
    assert.strictEqual(secondPage.headers.get("x-total-count"), "3");
    const second = await secondPage.json();
    assert.strictEqual(second.length, 1);
    assert.strictEqual(second[0].id, created[2].id);
  });

  it("GET /messages paginates over a date-filtered set with X-Total-Count", async () => {
    const author = "DatePagerAlice";
    const created: { id: string }[] = [];
    let firstCreatedAt = "";
    for (let i = 0; i < 3; i++) {
      const res = await postJson("/messages", {
        author,
        text: `datepager marker ${i}`,
      });
      assert.strictEqual(res.status, 201);
      const body = await res.json();
      created.push(body);
      if (i === 0) firstCreatedAt = body.createdAt;
      await postJson("/messages", {
        author: "DatePagerBob",
        text: `datepager marker other ${i}`,
      });
    }

    // since just before the first message includes all three of Alice's;
    // the header must report the filtered count, not the store total.
    const justBefore = new Date(Date.parse(firstCreatedAt) - 1).toISOString();
    const firstPage = await fetch(
      `${baseUrl}/messages?author=${author}&since=${encodeURIComponent(justBefore)}&limit=2&offset=0`,
    );
    assert.strictEqual(firstPage.status, 200);
    assert.strictEqual(firstPage.headers.get("x-total-count"), "3");
    assert.deepStrictEqual(
      (await firstPage.json()).map((m: { id: string }) => m.id),
      [created[0].id, created[1].id],
    );

    const secondPage = await fetch(
      `${baseUrl}/messages?author=${author}&since=${encodeURIComponent(justBefore)}&limit=2&offset=2`,
    );
    assert.strictEqual(secondPage.headers.get("x-total-count"), "3");
    assert.deepStrictEqual(
      (await secondPage.json()).map((m: { id: string }) => m.id),
      [created[2].id],
    );
  });

  // --- ?q= query language ---
  async function getQ(q: string, extra = "") {
    const res = await fetch(`${baseUrl}/messages?q=${encodeURIComponent(q)}${extra}`);
    return res;
  }
  async function idsFrom(res: Response): Promise<string[]> {
    const list = await res.json();
    assert.ok(Array.isArray(list));
    return list.map((m: { id: string }) => m.id);
  }

  it("?q= author clause matches exactly and case-sensitively", async () => {
    const a = await (await postJson("/messages", { author: "QAuthorAlice", text: "q author one" })).json();
    await postJson("/messages", { author: "QAuthorAlice", text: "q author two" });
    await postJson("/messages", { author: "qauthoralice", text: "lowercase decoy" });
    const res = await getQ("author:QAuthorAlice");
    assert.strictEqual(res.status, 200);
    const list = await res.json();
    assert.strictEqual(list.length, 2);
    assert.ok(list.every((m: { author: string }) => m.author === "QAuthorAlice"));
    assert.ok(list.some((m: { id: string }) => m.id === a.id));
    assert.deepStrictEqual(await idsFrom(await getQ("author:Qauthoralice")), []);
  });

  it("?q= has clause is a case-insensitive substring of text", async () => {
    const hit = await (await postJson("/messages", { author: "QHasAlice", text: "a VelociQuokka escaped" })).json();
    await postJson("/messages", { author: "QHasBob", text: "nothing quokka-free here" });
    for (const q of ["has:velociquokka", "has:VELOCIQUOKKA", "has:VelocIQuokka"]) {
      const ids = await idsFrom(await getQ(q));
      assert.deepStrictEqual(ids, [hit.id], `expected only hit for ${q}`);
    }
  });

  it("?q= AND binds tighter than OR (differs from left-to-right)", async () => {
    // A OR B AND C  ==  A OR (B AND C). Left-to-right would be (A OR B) AND C.
    const onlyA = await (await postJson("/messages", { author: "PrecA", text: "alpha only" })).json();
    const bAndC = await (await postJson("/messages", { author: "PrecB", text: "beta gamma" })).json();
    const onlyB = await (await postJson("/messages", { author: "PrecB", text: "beta only" })).json();
    const onlyC = await (await postJson("/messages", { author: "PrecC", text: "gamma only" })).json();
    assert.ok(onlyA.id && bAndC.id && onlyB.id && onlyC.id);
    const ids = await idsFrom(await getQ("has:alpha OR has:beta AND has:gamma"));
    // Correct precedence: alpha OR (beta AND gamma) -> onlyA + bAndC.
    // Left-to-right: (alpha OR beta) AND gamma -> only bAndC (onlyA lacks gamma).
    assert.deepStrictEqual(new Set(ids), new Set([onlyA.id, bAndC.id]));
    assert.ok(!ids.includes(onlyB.id));
    assert.ok(!ids.includes(onlyC.id));
  });

  it("?q= parentheses override AND/OR precedence", async () => {
    const onlyA = await (await postJson("/messages", { author: "ParenA", text: "delta only" })).json();
    const bAndC = await (await postJson("/messages", { author: "ParenB", text: "epsilon zeta" })).json();
    const onlyB = await (await postJson("/messages", { author: "ParenB", text: "epsilon only" })).json();
    const onlyC = await (await postJson("/messages", { author: "ParenC", text: "zeta only" })).json();
    assert.ok(onlyA.id && bAndC.id && onlyB.id && onlyC.id);
    // (delta OR epsilon) AND zeta -> only bAndC; unparenthesised would also include onlyA.
    const ids = await idsFrom(await getQ("(has:delta OR has:epsilon) AND has:zeta"));
    assert.deepStrictEqual(ids, [bAndC.id]);
    assert.ok(!ids.includes(onlyA.id));
  });

  it("?q= quoted phrases containing spaces match as one phrase", async () => {
    const hit = await (await postJson("/messages", { author: "QQuoteAlice", text: "the quick brown fox jumps" })).json();
    await postJson("/messages", { author: "QQuoteBob", text: "quick fox, no brown in between" });
    const ids = await idsFrom(await getQ('has:"quick brown"'));
    assert.deepStrictEqual(ids, [hit.id]);
    // Case-insensitivity also applies inside quotes.
    assert.deepStrictEqual(await idsFrom(await getQ('has:"QUICK BROWN"')), [hit.id]);
    // A quoted author value containing a space matches exactly.
    const spaced = await (await postJson("/messages", { author: "Q Spaced Author", text: "spaced author hit" })).json();
    assert.deepStrictEqual(await idsFrom(await getQ('author:"Q Spaced Author"')), [spaced.id]);
  });

  it("?q= after and before are strict about the boundary instant", async () => {
    const created = await (await postJson("/messages", { author: "QDateAlice", text: "q date boundary" })).json();
    const justBefore = new Date(Date.parse(created.createdAt) - 1).toISOString();
    const justAfter = new Date(Date.parse(created.createdAt) + 1).toISOString();
    assert.ok((await idsFrom(await getQ(`after:${justBefore}`))).includes(created.id));
    assert.ok(!(await idsFrom(await getQ(`after:${created.createdAt}`))).includes(created.id));
    assert.ok((await idsFrom(await getQ(`before:${justAfter}`))).includes(created.id));
    assert.ok(!(await idsFrom(await getQ(`before:${created.createdAt}`))).includes(created.id));
    // Range combining after AND before excludes both endpoints.
    const ids = await idsFrom(await getQ(`after:${justBefore} AND before:${justAfter}`));
    assert.ok(ids.includes(created.id));
    const empty = await idsFrom(await getQ(`after:${created.createdAt} AND before:${created.createdAt}`));
    assert.ok(!empty.includes(created.id));
  });

  it("?q= combines with ?author= conjunctively", async () => {
    const hit = await (await postJson("/messages", { author: "QCombAlice", text: "shared needle text" })).json();
    await postJson("/messages", { author: "QCombBob", text: "shared needle text" });
    await postJson("/messages", { author: "QCombAlice", text: "unrelated text" });
    const res = await getQ("has:needle", "&author=QCombAlice");
    assert.strictEqual(res.status, 200);
    assert.deepStrictEqual(await idsFrom(res), [hit.id]);
  });

  it("?q= empty value returns unfiltered results", async () => {
    const all = await (await fetch(`${baseUrl}/messages`)).json();
    const empty = await (await fetch(`${baseUrl}/messages?q=`)).json();
    assert.deepStrictEqual(empty.map((m: { id: string }) => m.id), all.map((m: { id: string }) => m.id));
    const absent = await (await fetch(`${baseUrl}/messages`)).json();
    assert.deepStrictEqual(absent.map((m: { id: string }) => m.id), all.map((m: { id: string }) => m.id));
    // Whitespace-only is also no filtering.
    const ws = await getQ("   ");
    assert.strictEqual(ws.status, 200);
    assert.strictEqual((await ws.json()).length, all.length);
  });

  it("?q= paginates over the filtered set with X-Total-Count", async () => {
    const author = "QPagedAlice";
    const created: { id: string }[] = [];
    for (let i = 0; i < 3; i++) {
      const res = await postJson("/messages", { author, text: `paged uniqueword ${i}` });
      assert.strictEqual(res.status, 201);
      created.push(await res.json());
      await postJson("/messages", { author: "QPagedBob", text: `paged uniqueword other ${i}` });
    }
    const q = `author:${author} AND has:uniqueword`;
    const first = await getQ(q, "&limit=2&offset=0");
    assert.strictEqual(first.status, 200);
    assert.strictEqual(first.headers.get("x-total-count"), "3");
    assert.deepStrictEqual(await idsFrom(first), [created[0].id, created[1].id]);
    const second = await getQ(q, "&limit=2&offset=2");
    assert.strictEqual(second.headers.get("x-total-count"), "3");
    assert.deepStrictEqual(await idsFrom(second), [created[2].id]);
    const pastEnd = await getQ(q, "&offset=99");
    assert.strictEqual(pastEnd.headers.get("x-total-count"), "3");
    assert.deepStrictEqual(await idsFrom(pastEnd), []);
  });

  it("?q= returns 400 JSON for malformed queries", async () => {
    const bad: string[] = [
      "unknownfield:value",          // unknown field
      "has:",                        // missing value
      'has:"unterminated',           // unbalanced quote
      "(has:foo",                    // unbalanced open parenthesis
      "has:foo)",                    // unbalanced close parenthesis
      "()",                          // empty clause / empty parentheses
      "AND has:foo",                 // leading operator
      "has:foo AND",                 // trailing operator
      "has:foo has:bar",             // missing operator
      "after:not-a-date",            // bad date
      "before:2027-13-45T99:99:99Z", // bad date
      'author:""',                   // empty quoted value
      ":value",                      // missing field
      "bareword",                    // no field:value
    ];
    for (const q of bad) {
      const res = await getQ(q);
      assert.strictEqual(res.status, 400, `expected 400 for q=${JSON.stringify(q)}`);
      const body = await res.json();
      assert.strictEqual(typeof body.error, "string");
    }
  });

});
