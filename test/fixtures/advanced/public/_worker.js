import { Hono } from "hono";
import { getConnInfo, serveStatic } from "hono-cloudflare-pages";

const app = new Hono();

app.get("/api/hello", (c) => c.json({ hello: "world" }));

app.get("/api/ip", (c) => {
  return c.json({ address: getConnInfo(c).remote.address ?? null });
});

app.use(serveStatic());

export default app;
