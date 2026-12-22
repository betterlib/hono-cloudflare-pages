import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const WRANGLER = join(ROOT, "node_modules", "wrangler", "bin", "wrangler.js");

interface PagesServer {
  url: string;
  stop(): Promise<void>;
}

function childEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    CI: "true",
    WRANGLER_SEND_METRICS: "false",
  };
  // Vitest sets these, and they change how a nested Wrangler process behaves.
  for (const key of Object.keys(env)) {
    if (key === "NODE_ENV" || key.startsWith("VITEST") || key === "TEST") {
      delete env[key];
    }
  }
  return env;
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

async function startPagesDev(fixture: string): Promise<PagesServer> {
  const dir = join(ROOT, "test", "fixtures", fixture);
  const port = await freePort();
  const child: ChildProcess = spawn(
    process.execPath,
    [
      WRANGLER,
      "pages",
      "dev",
      "public",
      "--port",
      String(port),
      "--ip",
      "127.0.0.1",
      "--compatibility-date",
      "2026-10-01",
      "--show-interactive-dev-session=false",
    ],
    {
      cwd: dir,
      detached: process.platform !== "win32",
      stdio: ["ignore", "pipe", "pipe"],
      env: childEnv(),
    }
  );
  let output = "";
  child.stdout?.on("data", (chunk: Buffer) => (output += chunk.toString()));
  child.stderr?.on("data", (chunk: Buffer) => (output += chunk.toString()));

  const stop = async (): Promise<void> => {
    if (child.pid === undefined || child.exitCode !== null) return;
    if (process.platform === "win32") {
      spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], {
        stdio: "ignore",
      });
      return;
    }
    process.kill(-child.pid, "SIGTERM");
    const exited = await Promise.race([
      new Promise<boolean>((resolve) =>
        child.once("exit", () => resolve(true))
      ),
      new Promise<boolean>((resolve) =>
        setTimeout(() => resolve(false), 10_000)
      ),
    ]);
    if (!exited && child.pid !== undefined) {
      process.kill(-child.pid, "SIGKILL");
    }
  };

  const url = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(
        `wrangler pages dev (${fixture}) exited early:\n${output}`
      );
    }
    try {
      const response = await fetch(`${url}/api/hello`, {
        signal: AbortSignal.timeout(5_000),
      });
      if (response.ok) return { url, stop };
    } catch {
      // Not listening yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  await stop();
  throw new Error(
    `wrangler pages dev (${fixture}) did not start within 90 seconds:\n${output}`
  );
}

describe("Functions mode (handle and handleMiddleware)", () => {
  let server: PagesServer;

  beforeAll(async () => {
    server = await startPagesDev("functions");
  });

  afterAll(async () => {
    await server.stop();
  });

  it("routes requests through handle()", async () => {
    const res = await fetch(`${server.url}/api/hello`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ hello: "world", user: "Joe" });
  });

  it("runs _middleware through handleMiddleware()", async () => {
    const res = await fetch(`${server.url}/api/hello`);
    expect(res.headers.get("x-middleware")).toBe("ran");
  });

  it("serves static assets through the middleware next()", async () => {
    const res = await fetch(`${server.url}/hello.txt`);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("hello from a static asset\n");
  });

  it("reads the client IP with getConnInfo()", async () => {
    const res = await fetch(`${server.url}/api/ip`, {
      headers: { "cf-connecting-ip": "203.0.113.7" },
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ address: "203.0.113.7" });
  });

  it("returns 404 for unknown API routes", async () => {
    const res = await fetch(`${server.url}/api/unknown`);
    expect(res.status).toBe(404);
  });
});

describe("Advanced mode (_worker.js with serveStatic)", () => {
  let server: PagesServer;

  beforeAll(async () => {
    server = await startPagesDev("advanced");
  });

  afterAll(async () => {
    await server.stop();
  });

  it("routes requests through the worker", async () => {
    const res = await fetch(`${server.url}/api/hello`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ hello: "world" });
  });

  it("serves static assets with serveStatic()", async () => {
    const res = await fetch(`${server.url}/hello.txt`);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("hello from a static asset\n");
  });

  it("reads the client IP with getConnInfo()", async () => {
    const res = await fetch(`${server.url}/api/ip`, {
      headers: { "cf-connecting-ip": "203.0.113.7" },
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ address: "203.0.113.7" });
  });

  it("returns 404 when ASSETS has no matching file", async () => {
    const res = await fetch(`${server.url}/missing.txt`);
    expect(res.status).toBe(404);
  });
});
