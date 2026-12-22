import * as hono from "hono";
import { Hono } from "hono";
import type { Context, Env, Input, MiddlewareHandler, Schema } from "hono";
import { HTTPException } from "hono/http-exception";
import type { Router } from "hono/router";

// `BlankSchema` is not part of Hono's public API, so it is defined here with the same shape Hono uses internally (`{}`).
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
type BlankSchema = {};

// Ref: https://github.com/cloudflare/workerd/blob/main/types/defines/pages.d.ts
// The `any` and `{}` types below are the original adapter's public types.
/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-empty-object-type */

type Params<P extends string = any> = Record<P, string | string[]>;

export type EventContext<
  Env = {},
  P extends string = any,
  Data = Record<string, unknown>,
> = {
  request: Request;
  functionPath: string;
  waitUntil: (promise: Promise<unknown>) => void;
  passThroughOnException: () => void;
  props?: any;
  next: (input?: Request | string, init?: RequestInit) => Promise<Response>;
  env: Env & { ASSETS: { fetch: typeof fetch } };
  params: Params<P>;
  data: Data;
};

declare type PagesFunction<
  Env = unknown,
  Params extends string = any,
  Data extends Record<string, unknown> = Record<string, unknown>,
> = (context: EventContext<Env, Params, Data>) => Response | Promise<Response>;

/* eslint-enable @typescript-eslint/no-explicit-any, @typescript-eslint/no-empty-object-type */

export const handle =
  <
    E extends Env = Env,
    S extends Schema = BlankSchema,
    BasePath extends string = "/",
  >(
    app: Hono<E, S, BasePath>
  ): PagesFunction<E["Bindings"]> =>
  (eventContext) => {
    return app.fetch(
      eventContext.request,
      { ...eventContext.env, eventContext },
      {
        waitUntil: eventContext.waitUntil,
        passThroughOnException: eventContext.passThroughOnException,
        props: {},
        // `props` was added to Hono's `ExecutionContext` type in a later 4.x release.
        // Passing it at runtime is harmless on older versions, which simply ignore the extra property.
      } as Parameters<Hono<E, S, BasePath>["fetch"]>[2]
    );
  };

// `Context` was only exported as a type from the `hono` entry point until 4.12.23, so older 4.x versions have no constructor to import.
// The fallback in `handleMiddleware` below covers those versions.
type ContextConstructor = new (
  req: Request,
  options: {
    env: unknown;
    executionCtx: unknown;
    path: string;
    matchResult: unknown;
    notFoundHandler: (context: Context) => Response;
  }
) => Context;

// Bundlers warn about `hono.Context` on versions that do not export it, so the lookup is dynamic.
const ContextConstructor = Reflect.get(hono, "Context") as
  ContextConstructor | undefined;

// Reuse the installed Hono version's own path calculation and router so `c.req.path` and the matched route are what a Hono app would see.
// The app never handles a request.
const createRequestResolver = () => {
  const app = new Hono();
  app.use((_c, next) => next());
  // The catch-all matches every request the same way, so one result is shared.
  const matchResult = app.router.match("ALL", "/");
  return (request: Request) => ({
    path: app.getPath(request, {}),
    matchResult,
  });
};

// The same default a Hono app passes to its contexts.
// Without it, `c.notFound()` falls back to an empty 200 response.
const notFoundHandler = (context: Context): Response =>
  context.text("404 Not Found", 404);

type MiddlewareEnv<E extends Env> = E & {
  Bindings: {
    eventContext: EventContext;
  };
};

async function runMiddleware<E extends Env, P extends string, I extends Input>(
  middleware: MiddlewareHandler<MiddlewareEnv<E>, P, I>,
  context: Context,
  executionCtx: EventContext
): Promise<Response> {
  let response: Response | void = undefined;

  try {
    response = await middleware(
      context as Parameters<MiddlewareHandler<MiddlewareEnv<E>, P, I>>[0],
      async () => {
        try {
          context.res = await executionCtx.next();
        } catch (error) {
          if (error instanceof Error) {
            context.error = error;
          } else {
            throw error;
          }
        }
      }
    );
  } catch (error) {
    if (error instanceof Error) {
      context.error = error;
    } else {
      throw error;
    }
  }

  if (response) {
    return response;
  }

  if (context.error instanceof HTTPException) {
    return context.error.getResponse();
  }

  if (context.error) {
    throw context.error;
  }

  // Without a response, `context.res` defaults to a 404 before Hono 4.8.0 and to an empty 200 since then.
  if (!context.finalized) {
    return context.body(null, 200);
  }

  return context.res;
}

// Matches every request, unlike Hono's default router on the versions that need the fallback.
// That router throws on methods such as PROPFIND in 4.0.0, and `*` does not match a path with a decoded line break in later versions.
const createSingleRouteRouter = <T>(): Router<T> => {
  const handlers: [T, Record<string, string>][] = [];
  return {
    name: "SingleRouteRouter",
    add: (_method, _path, handler) => {
      handlers.push([handler, {}]);
    },
    match: () => [handlers],
  };
};

// Hono versions without a `Context` value export: let a Hono app create the context instead.
// The middleware itself, including its `next()` (which calls the Pages `next`), runs through `runMiddleware` exactly as with a constructed context.
const createFallbackHandler = <
  E extends Env,
  P extends string,
  I extends Input,
>(
  middleware: MiddlewareHandler<MiddlewareEnv<E>, P, I>
): PagesFunction<E["Bindings"]> => {
  const app = new Hono<MiddlewareEnv<Env>>({
    router: createSingleRouteRouter(),
  });
  app.onError((error) => {
    throw error;
  });
  app.use(async (c) =>
    runMiddleware(middleware, c as unknown as Context, c.env.eventContext)
  );
  return async (executionCtx) =>
    app.fetch(
      executionCtx.request,
      { ...executionCtx.env, eventContext: executionCtx },
      executionCtx as Parameters<typeof app.fetch>[2]
    );
};

/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-empty-object-type */
export function handleMiddleware<
  E extends Env = {},
  P extends string = any,
  I extends Input = {},
>(
  middleware: MiddlewareHandler<MiddlewareEnv<E>, P, I>
): PagesFunction<E["Bindings"]> {
  /* eslint-enable @typescript-eslint/no-explicit-any, @typescript-eslint/no-empty-object-type */
  if (!ContextConstructor) {
    return createFallbackHandler(middleware);
  }

  const resolveRequest = createRequestResolver();
  return async (executionCtx) => {
    const context = new ContextConstructor(executionCtx.request, {
      env: { ...executionCtx.env, eventContext: executionCtx },
      executionCtx,
      ...resolveRequest(executionCtx.request),
      notFoundHandler,
    });
    return runMiddleware(middleware, context, executionCtx);
  };
}

declare abstract class FetcherLike {
  fetch(
    input: Parameters<typeof fetch>[0],
    init?: RequestInit
  ): Promise<Response>;
}

/**
 * Serves static assets from the `ASSETS` binding in advanced mode.
 * Returns `c.notFound()` when no asset matches, and throws a `TypeError` if the binding is missing.
 * @see https://developers.cloudflare.com/pages/functions/advanced-mode/
 * @example
 * ```ts
 * // _worker.js
 * import { Hono } from 'hono'
 * import { serveStatic } from 'hono-cloudflare-pages'
 *
 * const app = new Hono()
 * app.use(serveStatic())
 *
 * export default app
 * ```
 */
export const serveStatic = (): MiddlewareHandler => {
  return async (c) => {
    const env = c.env as { ASSETS?: FetcherLike } | undefined;
    if (typeof env?.ASSETS?.fetch !== "function") {
      throw new TypeError(
        "serveStatic() requires the ASSETS binding, which Cloudflare Pages provides in advanced mode"
      );
    }
    const res = await env.ASSETS.fetch(c.req.raw);
    if (res.status === 404) {
      return c.notFound();
    }
    return res;
  };
};
