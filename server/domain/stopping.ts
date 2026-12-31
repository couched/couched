import type { Server, ServerResponse } from "node:http";
import { Server as NetServer } from "node:net";

/** A proxy keeps connections open to use them again: Cloudflare's tunnel for 90 seconds. If we hung up first, it could be just as a message comes in. */
const KEEP_OPEN_MS = 95_000;
/** How long a proxy has, once we stop, to find out that it should use another connection. */
const HANG_UP_AFTER_MS = 5_000;
/** For what is still being written down after the last reply went out. */
const LAST_WORDS_MS = 1_000;

/**
 * Lets a server stop without cutting anyone off. Node's own way hangs up every
 * connection nobody is using that instant, and goes on taking requests on the
 * others. This way each reply from then on says to use another connection next
 * time, and the program quits when the last one has gone out.
 */
export function stopGently(server: Server, quit: () => void): void {
  server.keepAliveTimeout = KEEP_OPEN_MS;
  const underWay = new Set<ServerResponse>();
  let stopping = false;
  const isTheLastHere = (response: ServerResponse) => {
    if (!response.headersSent) response.shouldKeepAlive = false;
  };
  server.prependListener("request", (_request, response) => {
    if (stopping) isTheLastHere(response);
    underWay.add(response);
    response.once("close", () => underWay.delete(response));
  });
  server.close = (done) => {
    if (!stopping) {
      stopping = true;
      underWay.forEach(isTheLastHere);
      const hangUp = setInterval(() => server.closeIdleConnections(), HANG_UP_AFTER_MS);
      server.once("close", () => {
        clearInterval(hangUp);
        setTimeout(quit, LAST_WORDS_MS);
      });
    }
    NetServer.prototype.close.call(server, done);
    return server;
  };
}
