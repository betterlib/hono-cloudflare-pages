import { Hono } from "hono";
import { getConnInfo, handle } from "hono-cloudflare-pages";
import type { EventContext } from "hono-cloudflare-pages";

type Env = {
  Bindings: {
    eventContext: EventContext;
  };
};

const app = new Hono<Env>().basePath("/api");

app.get("/hello", (c) =>
  c.json({ hello: "world", user: c.env.eventContext.data.user })
);

app.get("/ip", (c) =>
  c.json({ address: getConnInfo(c).remote.address ?? null })
);

export const onRequest = handle(app);
