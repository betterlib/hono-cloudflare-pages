import { handleMiddleware } from "hono-cloudflare-pages";

export const onRequest = handleMiddleware(async (c, next) => {
  c.env.eventContext.data.user = "Joe";
  await next();
  c.res.headers.set("x-middleware", "ran");
});
