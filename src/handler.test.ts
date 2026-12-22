import { Hono } from "hono";
import { getCookie } from "hono/cookie";
import { HTTPException } from "hono/http-exception";
import { describe, expect, it, vi } from "vitest";
import type { EventContext } from "./handler";
import { handle, handleMiddleware, serveStatic } from "./handler";

type Env = {
  Bindings: {
    TOKEN: string;
  };
};

function createEventContext(
  context: Partial<EventContext<Env["Bindings"]>>
): EventContext<Env["Bindings"]> {
  return {
    data: {},
    env: {
      ...context.env,
      ASSETS: { fetch: vi.fn(), ...context.env?.ASSETS },
      TOKEN: context.env?.TOKEN ?? "HONOISHOT",
    },
    functionPath: "_worker.js",
    next: vi.fn(),
    params: {},
    passThroughOnException: vi.fn(),
    props: {},
    request: new Request("http://localhost/api/foo"),
    waitUntil: vi.fn(),
    ...context,
  };
}

describe("Adapter for Cloudflare Pages", () => {
  it("Should return 200 response", async () => {
    const request = new Request("http://localhost/api/foo");
    const env = {
      ASSETS: { fetch },
      TOKEN: "HONOISHOT",
    };
    const waitUntil = vi.fn();
    const passThroughOnException = vi.fn();
    const props = {};
    const eventContext = createEventContext({
      request,
      env,
      waitUntil,
      passThroughOnException,
    });
    const app = new Hono<Env>();
    const appFetchSpy = vi.spyOn(app, "fetch");
    app.get("/api/foo", (c) => {
      return c.json({ TOKEN: c.env.TOKEN, requestURL: c.req.url });
    });
    const handler = handle(app);
    const res = await handler(eventContext);
    expect(appFetchSpy).toHaveBeenCalledWith(
      request,
      { ...env, eventContext },
      { waitUntil, passThroughOnException, props }
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      TOKEN: "HONOISHOT",
      requestURL: "http://localhost/api/foo",
    });
  });

  it("Should not use `basePath()` if path argument is not passed", async () => {
    const request = new Request("http://localhost/api/error");
    const eventContext = createEventContext({ request });
    const app = new Hono().basePath("/api");

    app.onError((e) => {
      throw e;
    });
    app.get("/error", () => {
      throw new Error("Custom Error");
    });

    const handler = handle(app);
    // It does throw the error if app is NOT "subApp"
    expect(() => handler(eventContext)).toThrowError("Custom Error");
  });

  it("Should expose eventContext as a binding", async () => {
    const eventContext = createEventContext({});
    const app = new Hono<Env>();
    app.get("/api/foo", (c) => {
      const env = c.env as Env["Bindings"] & { eventContext: EventContext };
      return c.json({
        functionPath: env.eventContext.functionPath,
        // `props` is only in the `ExecutionContext` type from later 4.x versions, but it is passed at runtime on every version.
        props: (c.executionCtx as unknown as { props: unknown }).props,
      });
    });
    const res = await handle(app)(eventContext);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ functionPath: "_worker.js", props: {} });
  });
});

describe("Middleware adapter for Cloudflare Pages", () => {
  it("Should return the middleware response", async () => {
    const request = new Request("http://localhost/api/foo", {
      headers: {
        Cookie: "my_cookie=1234",
      },
    });
    const next = vi
      .fn()
      .mockResolvedValue(Response.json("From Cloudflare Pages"));
    const eventContext = createEventContext({ request, next });
    const handler = handleMiddleware(async (c, next) => {
      const cookie = getCookie(c, "my_cookie");

      await next();

      return c.json({ cookie, response: await c.res.json() });
    });

    const res = await handler(eventContext);

    expect(next).toHaveBeenCalled();

    expect(await res.json()).toEqual({
      cookie: "1234",
      response: "From Cloudflare Pages",
    });
  });

  it("Should return the middleware response when exceptions are handled", async () => {
    const request = new Request("http://localhost/api/foo");
    const handler = handleMiddleware(async (c, next) => {
      await next();

      return c.json({ error: c.error?.message });
    });

    const next = vi.fn().mockRejectedValue(new Error("Error from next()"));
    const eventContext = createEventContext({ request, next });
    const res = await handler(eventContext);

    expect(next).toHaveBeenCalled();

    expect(await res.json()).toEqual({
      error: "Error from next()",
    });
  });

  it("Should return the middleware response if next() is not called", async () => {
    const request = new Request("http://localhost/api/foo");
    const handler = handleMiddleware(async (c) => {
      return c.json({ response: "Skip Cloudflare Pages" });
    });

    const next = vi.fn();
    const eventContext = createEventContext({ request, next });
    const res = await handler(eventContext);

    expect(next).not.toHaveBeenCalled();

    expect(await res.json()).toEqual({
      response: "Skip Cloudflare Pages",
    });
  });

  it("Should return the Pages response if the middleware does not return a response", async () => {
    const request = new Request("http://localhost/api/foo");
    const handler = handleMiddleware((_c, next) => next());

    const next = vi
      .fn()
      .mockResolvedValue(Response.json("From Cloudflare Pages"));
    const eventContext = createEventContext({ request, next });
    const res = await handler(eventContext);

    expect(next).toHaveBeenCalled();

    expect(await res.json()).toEqual("From Cloudflare Pages");
  });

  it("Should handle a HTTPException by returning error.getResponse()", async () => {
    const request = new Request("http://localhost/api/foo");
    const handler = handleMiddleware(() => {
      const res = new Response("Unauthorized", { status: 401 });
      throw new HTTPException(401, { res });
    });

    const next = vi.fn();
    const eventContext = createEventContext({ request, next });
    const res = await handler(eventContext);

    expect(next).not.toHaveBeenCalled();

    expect(res.status).toBe(401);
    expect(await res.text()).toBe("Unauthorized");
  });

  it("Should handle an HTTPException thrown by next()", async () => {
    const request = new Request("http://localhost/api/foo");
    const handler = handleMiddleware((_c, next) => next());

    const next = vi
      .fn()
      .mockRejectedValue(
        new HTTPException(401, { res: Response.json("Unauthorized") })
      );
    const eventContext = createEventContext({ request, next });
    const res = await handler(eventContext);

    expect(next).toHaveBeenCalled();

    expect(await res.json()).toEqual("Unauthorized");
  });

  it("Should handle an Error thrown by next()", async () => {
    const request = new Request("http://localhost/api/foo");
    const handler = handleMiddleware((_c, next) => next());

    const next = vi.fn().mockRejectedValue(new Error("Error from next()"));
    const eventContext = createEventContext({ request, next });
    await expect(handler(eventContext)).rejects.toThrowError(
      "Error from next()"
    );
    expect(next).toHaveBeenCalled();
  });

  it("Should handle a non-Error thrown by next()", async () => {
    const request = new Request("http://localhost/api/foo");
    const handler = handleMiddleware((_c, next) => next());

    const next = vi.fn().mockRejectedValue("Error from next()");
    const eventContext = createEventContext({ request, next });
    await expect(handler(eventContext)).rejects.toThrowError(
      "Error from next()"
    );
    expect(next).toHaveBeenCalled();
  });

  it("Should rethrow an Error", async () => {
    const request = new Request("http://localhost/api/foo");
    const handler = handleMiddleware(() => {
      throw new Error("Something went wrong");
    });

    const next = vi.fn();
    const eventContext = createEventContext({ request, next });
    await expect(handler(eventContext)).rejects.toThrowError(
      "Something went wrong"
    );
    expect(next).not.toHaveBeenCalled();
  });

  it("Should rethrow non-Error exceptions", async () => {
    const request = new Request("http://localhost/api/foo");
    const handler = handleMiddleware(() =>
      Promise.reject("Something went wrong")
    );
    const next = vi.fn();
    const eventContext = createEventContext({ request, next });
    await expect(handler(eventContext)).rejects.toThrowError(
      "Something went wrong"
    );
    expect(next).not.toHaveBeenCalled();
  });

  it("Should set the data in eventContext.data", async () => {
    const next = vi.fn();
    const eventContext = createEventContext({ next });
    const handler = handleMiddleware(async (c, next) => {
      c.env.eventContext.data.user = "Joe";
      await next();
    });
    expect(eventContext.data.user).toBeUndefined();
    await handler(eventContext);
    expect(eventContext.data.user).toBe("Joe");
  });

  it("Should respond with 404 when the middleware returns c.notFound()", async () => {
    const request = new Request("http://localhost/api/foo");
    const handler = handleMiddleware(async (c) => c.notFound());
    const next = vi.fn();
    const eventContext = createEventContext({ request, next });
    const res = await handler(eventContext);
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toBe(404);
    expect(await res.text()).toBe("404 Not Found");
  });

  it("Should respond with an empty 200 if the middleware neither calls next() nor returns a response", async () => {
    const handler = handleMiddleware(async (c) => {
      c.header("x-middleware", "ran");
      c.header("set-cookie", "a=1", { append: true });
      c.header("set-cookie", "b=2", { append: true });
    });
    const next = vi.fn();
    const res = await handler(createEventContext({ next }));
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("");
    expect(res.headers.get("x-middleware")).toBe("ran");
    expect(res.headers.getSetCookie()).toEqual(["a=1", "b=2"]);
  });

  it("Should run the middleware for non-standard request methods", async () => {
    const request = new Request("http://localhost/api/foo", {
      method: "PROPFIND",
    });
    const handler = handleMiddleware(async (c) => c.text(c.req.method));
    const res = await handler(createEventContext({ request }));
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("PROPFIND");
  });

  it("Should run the middleware for paths with an encoded line break", async () => {
    const request = new Request("http://localhost/api/foo%0Abar");
    const next = vi.fn().mockResolvedValue(new Response("page"));
    const handler = handleMiddleware(async (_c, next) => {
      await next();
    });
    const res = await handler(createEventContext({ request, next }));
    expect(next).toHaveBeenCalled();
    expect(res.status).toBe(200);
  });

  it("Should keep concurrent requests to one handler separate", async () => {
    const handler = handleMiddleware(async (c, next) => {
      await next();
      return c.text(`${c.req.path} ${await c.res.text()}`);
    });
    const respond = async (path: string) => {
      const res = await handler(
        createEventContext({
          request: new Request(`http://localhost${path}`),
          next: async () => new Response(`page of ${path}`),
        })
      );
      return res.text();
    };
    expect(await Promise.all([respond("/a"), respond("/b")])).toEqual([
      "/a page of /a",
      "/b page of /b",
    ]);
  });

  it("Should expose the request path as c.req.path", async () => {
    const request = new Request("http://localhost/api/foo/42");
    const handler = handleMiddleware(async (c) => c.json({ path: c.req.path }));
    const eventContext = createEventContext({ request });
    const res = await handler(eventContext);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ path: "/api/foo/42" });
  });

  it("Should expose encoded request paths the same way a Hono app does", async () => {
    const request = new Request(
      "http://localhost/api/%E3%81%82%20b/foo%2Fbar?x=1"
    );
    const handler = handleMiddleware(async (c) => c.json({ path: c.req.path }));
    const eventContext = createEventContext({ request });
    const res = await handler(eventContext);
    expect(res.status).toBe(200);
    // Path decoding changed across Hono 4.x releases, so compare against the installed version's own calculation instead of a fixed string.
    expect(await res.json()).toEqual({
      path: new Hono().getPath(request, {}),
    });
  });

  it("Should expose the same c.req.routePath as a catch-all middleware in a Hono app", async () => {
    // Hono v5 removed `routePath` from the request type.
    const readRoutePath = (c: { req: unknown }) =>
      (c.req as { routePath?: string }).routePath;
    const request = new Request("http://localhost/api/foo/42");
    const app = new Hono();
    app.use(async (c) => c.json({ routePath: readRoutePath(c) }));
    const expected = await (await app.fetch(request)).json();

    const handler = handleMiddleware(async (c) =>
      c.json({ routePath: readRoutePath(c) })
    );
    const res = await handler(createEventContext({ request }));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(expected);
  });
});

describe("serveStatic()", () => {
  it("Should pass the raw request to ASSETS.fetch", async () => {
    const assetsFetch = vi.fn().mockResolvedValue(new Response("foo.png"));
    const request = new Request("http://localhost/foo.png");
    const env = {
      ASSETS: { fetch: assetsFetch },
      TOKEN: "HONOISHOT",
    };

    const eventContext = createEventContext({ request, env });
    const app = new Hono<Env>();
    app.use(serveStatic());
    const handler = handle(app);
    const res = await handler(eventContext);

    expect(assetsFetch).toHaveBeenCalledWith(request);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("foo.png");
  });

  it("Should respond with 404 if ASSETS.fetch returns a 404 response", async () => {
    const assetsFetch = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 404 }));
    const request = new Request("http://localhost/foo.png");
    const env = {
      ASSETS: { fetch: assetsFetch },
      TOKEN: "HONOISHOT",
    };

    const eventContext = createEventContext({ request, env });
    const app = new Hono<Env>();
    app.use(serveStatic());
    const handler = handle(app);
    const res = await handler(eventContext);

    expect(assetsFetch).toHaveBeenCalledWith(request);
    expect(res.status).toBe(404);
  });

  it("Should respond with 404 through handleMiddleware if ASSETS.fetch returns a 404 response", async () => {
    const assetsFetch = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 404 }));
    const request = new Request("http://localhost/foo.png");
    const env = {
      ASSETS: { fetch: assetsFetch },
      TOKEN: "HONOISHOT",
    };

    const eventContext = createEventContext({ request, env });
    const handler = handleMiddleware((c, next) => serveStatic()(c, next));
    const res = await handler(eventContext);

    expect(assetsFetch).toHaveBeenCalledWith(request);
    expect(res.status).toBe(404);
    expect(await res.text()).toBe("404 Not Found");
  });

  it("Should throw a clear error if the ASSETS binding is missing", async () => {
    const request = new Request("http://localhost/foo.png");
    const eventContext = createEventContext({
      request,
      env: {
        ASSETS: undefined as unknown as { fetch: typeof fetch },
        TOKEN: "HONOISHOT",
      },
    });
    const handler = handleMiddleware((c, next) => serveStatic()(c, next));
    await expect(handler(eventContext)).rejects.toThrowError(
      new TypeError(
        "serveStatic() requires the ASSETS binding, which Cloudflare Pages provides in advanced mode"
      )
    );
  });
});
