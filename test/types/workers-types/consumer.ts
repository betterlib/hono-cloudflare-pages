// Consumer-side type usage in a Pages project whose globals come from
// `@cloudflare/workers-types`. This file is type-checked only, with its own
// tsconfig, because those globals conflict with `@types/node`.
import { Hono } from "hono";
import type { EventContext as AdapterEventContext } from "../../../src/index";
import {
  getConnInfo,
  handle,
  handleMiddleware,
  serveStatic,
} from "../../../src/index";

type Bindings = {
  TOKEN: string;
  KV: KVNamespace;
};

type Env = {
  Bindings: Bindings;
};

const app = new Hono<Env>();

app.get("/", async (c) => {
  const value = await c.env.KV.get(c.env.TOKEN);
  return c.text(`${value}:${getConnInfo(c).remote.address}`);
});

export const onRequest: PagesFunction<Bindings> = handle(app);
export const onRequestUntypedEnv: PagesFunction = handle(new Hono());
export const onRequestTypedParams: PagesFunction<
  Bindings,
  "id",
  { user: string }
> = handle(app);

export const onRequestMiddleware: PagesFunction<Bindings> =
  handleMiddleware<Env>(async (c, next) => {
    const eventContext: AdapterEventContext = c.env.eventContext;
    eventContext.data.user = c.env.TOKEN;
    await next();
  });

export const onRequestMiddlewareChain: PagesFunction<Bindings>[] = [
  handleMiddleware((_c, next) => next()),
  onRequestMiddleware,
];

// An app reads the event context by declaring it as a binding.
const appWithEventContext = new Hono<{
  Bindings: {
    eventContext: AdapterEventContext<Bindings, string, { user: string }>;
  };
}>();
appWithEventContext.get("/user", (c) => {
  const user: string = c.env.eventContext.data.user;
  return c.json({ user });
});
export const onRequestWithEventContext = handle(appWithEventContext);

type AdvancedModeBindings = {
  ASSETS: Fetcher;
};

const worker = new Hono<{ Bindings: AdvancedModeBindings }>();
worker.use(serveStatic());
export default worker satisfies ExportedHandler<AdvancedModeBindings>;
