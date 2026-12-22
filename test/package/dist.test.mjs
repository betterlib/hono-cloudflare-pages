// Runs the built package with the Node.js test runner, because Vitest does not support Node.js 20, the lowest version in `engines`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Hono } from "hono";
import {
  getConnInfo,
  handle,
  handleMiddleware,
  serveStatic,
} from "hono-cloudflare-pages";

const createEventContext = (path) => ({
  request: new Request(`http://localhost${path}`, {
    headers: { "cf-connecting-ip": "203.0.113.7" },
  }),
  functionPath: "",
  waitUntil: () => {},
  passThroughOnException: () => {},
  next: async () => new Response("from next()"),
  env: { ASSETS: { fetch: async () => new Response("from ASSETS") } },
  params: {},
  data: {},
});

test("handle() serves routes and getConnInfo() reads the client IP", async () => {
  const app = new Hono();
  app.get("/ip", (c) => c.text(getConnInfo(c).remote.address));
  const res = await handle(app)(createEventContext("/ip"));
  assert.equal(await res.text(), "203.0.113.7");
});

test("serveStatic() serves the ASSETS binding", async () => {
  const app = new Hono();
  app.use(serveStatic());
  const res = await handle(app)(createEventContext("/hello.txt"));
  assert.equal(await res.text(), "from ASSETS");
});

test("handleMiddleware() wraps the Pages next()", async () => {
  const eventContext = createEventContext("/");
  const res = await handleMiddleware(async (c, next) => {
    c.env.eventContext.data.user = "Joe";
    await next();
    c.res.headers.set("x-middleware", "ran");
  })(eventContext);
  assert.equal(await res.text(), "from next()");
  assert.equal(res.headers.get("x-middleware"), "ran");
  assert.equal(eventContext.data.user, "Joe");
});
