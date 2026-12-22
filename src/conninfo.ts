import type { Context } from "hono";

// The `hono/conninfo` entry point (and its `GetConnInfo` type) only exists
// from Hono 4.4.0, so the same shape is defined here. The resulting
// `getConnInfo` stays assignable to `GetConnInfo` where that type exists.
type GetConnInfo = (c: Context) => {
  remote: {
    transport?: "tcp" | "udp";
    port?: number;
    address?: string;
    addressType?: "IPv6" | "IPv4" | undefined;
  };
};

/**
 * Get connection information from Cloudflare Pages
 * @param c - Context
 * @returns Connection information including remote address
 * @example
 * ```ts
 * import { Hono } from 'hono'
 * import { handle, getConnInfo } from 'hono-cloudflare-pages'
 *
 * const app = new Hono()
 *
 * app.get('/', (c) => {
 *   const info = getConnInfo(c)
 *   return c.text(`Your IP: ${info.remote.address}`)
 * })
 *
 * export const onRequest = handle(app)
 * ```
 */
export const getConnInfo: GetConnInfo = (c) => ({
  remote: {
    address: c.req.header("cf-connecting-ip"),
  },
});
