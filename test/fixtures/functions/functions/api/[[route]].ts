import { Hono } from "hono";
import { getConnInfo, handle } from "hono-cloudflare-pages";
import type { EventContext } from "hono-cloudflare-pages";

type Env = {
  Bindings: {
    eventContext: EventContext;
  };
};

const app = new Hono<Env>();

app.get("/api/hello", (c) => {
  return c.json({ hello: "world", user: c.env.eventContext.data.user });
});

app.get("/api/ip", (c) => {
  return c.json({ address: getConnInfo(c).remote.address ?? null });
});

export const onRequest = handle(app);
