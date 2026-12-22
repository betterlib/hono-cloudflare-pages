// Consumer-side type usage, checked against every Hono version in the CI
// matrix. This file is type-checked only; it is not executed by the tests.
import { Hono } from "hono";
import type { EventContext } from "../../src/index";
import {
  getConnInfo,
  handle,
  handleMiddleware,
  serveStatic,
} from "../../src/index";

type Bindings = {
  TOKEN: string;
};

type Env = {
  Bindings: Bindings;
};

const app = new Hono<Env>();

app.get("/", (c) => {
  const info = getConnInfo(c);
  const address: string | undefined = info.remote.address;
  return c.text(`${c.env.TOKEN}:${address ?? "unknown"}`);
});

app.use("/static/*", serveStatic());

export const onRequest = handle(app);

// The handler returned by `handle` accepts a Pages event context whose env
// carries the app bindings plus the ASSETS fetcher.
const pagesFunction: (
  context: EventContext<Bindings>
) => Response | Promise<Response> = onRequest;
void pagesFunction;

// An app with a base path keeps working through `handle`.
const basedApp = new Hono<Env>().basePath("/api");
basedApp.get("/hello", (c) => c.text(c.env.TOKEN));
export const onRequestBased = handle(basedApp);

export const onRequestMiddleware = handleMiddleware<Env>(async (c, next) => {
  const eventContext: EventContext = c.env.eventContext;
  const token: string = c.env.TOKEN;
  c.env.eventContext.data.user = token;
  void eventContext;
  await next();
});
