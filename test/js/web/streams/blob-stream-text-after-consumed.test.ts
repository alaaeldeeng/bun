import { expect, test } from "bun:test";

test("ReadableStream.text() on blob-backed stream after body consumed does not crash", async () => {
  const response = Response.json({ hello: "world" });
  const body = response.body!;

  // First call consumes the blob store via the fast path
  const text = await body.text();
  expect(text).toBe('{"hello":"world"}');

  // Second call should not crash - store is already consumed
  const text2 = await body.text();
  expect(text2).toBe("");
});
