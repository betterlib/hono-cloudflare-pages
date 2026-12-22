import { Hono } from "hono";
import type { Context } from "hono";
import { describe, expect, it } from "vitest";
import { getConnInfo } from "./conninfo";

// `Context` is not a value export in older Hono 4.x versions, so capture a
// context from a throwaway app instead of constructing one directly.
async function contextFor(req: Request): Promise<Context> {
  let captured: Context | undefined;
  const app = new Hono();
  app.get("/", (c) => {
    captured = c as unknown as Context;
    return c.text("ok");
  });
  await app.fetch(req);
  if (!captured) {
    throw new Error("context was not captured");
  }
  return captured;
}

describe("getConnInfo", () => {
  it("Should return the client IP from cf-connecting-ip header", async () => {
    const address = Math.random().toString();
    const req = new Request("http://localhost/", {
      headers: {
        "cf-connecting-ip": address,
      },
    });
    const c = await contextFor(req);

    const info = getConnInfo(c);

    expect(info.remote.address).toBe(address);
    expect(info.remote.addressType).toBeUndefined();
  });

  it("Should return undefined when cf-connecting-ip header is not present", async () => {
    const c = await contextFor(new Request("http://localhost/"));

    const info = getConnInfo(c);

    expect(info.remote.address).toBeUndefined();
  });
});
