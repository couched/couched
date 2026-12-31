import { Agent, createServer, get, type Server } from "node:http";
import type { AddressInfo } from "node:net";

import { afterEach, expect, it } from "vitest";

import { stopGently } from "./stopping.js";

let server: Server;
/** One connection, used again and again, like a proxy's. */
const proxy = new Agent({ keepAlive: true, maxSockets: 1 });
afterEach(() => proxy.destroy());

/** Replies after as many milliseconds as the address says. */
async function open(quit: () => void): Promise<void> {
  server = createServer((request, response) => {
    setTimeout(() => response.end("hello"), Number(request.url?.slice(1)));
  });
  stopGently(server, quit);
  await new Promise<void>((listening) => server.listen(0, listening));
}
const ask = (ms: number, port = (server.address() as AddressInfo).port) =>
  new Promise<string | undefined>((answered, failed) => {
    get({ port, path: `/${ms}`, agent: proxy }, (response) => {
      response.resume();
      response.on("end", () => answered(response.headers.connection));
    }).on("error", failed);
  });

it("finishes the reply under way, says to use another connection, and then quits", async () => {
  const order: string[] = [];
  const quit = new Promise<void>((done) => {
    void open(() => {
      order.push("quit");
      done();
    }).then(async () => {
      expect(await ask(0)).toBe("keep-alive");
      const slow = ask(300);
      setTimeout(() => server.close(), 100);
      expect(await slow).toBe("close");
      order.push("answered");
    });
  });
  await quit;
  expect(order).toEqual(["answered", "quit"]);
});

it("still answers on a connection that was open when it was told to stop", async () => {
  await open(() => {});
  const { port } = server.address() as AddressInfo;
  await ask(0);
  server.close();
  expect(await ask(0, port)).toBe("close");
  await expect(ask(0, port)).rejects.toMatchObject({ code: "ECONNREFUSED" });
});
