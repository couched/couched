/**
 * Told to stop, the server takes nobody new and finishes the replies it is
 * writing. The database and the reading in of sources would keep the program
 * itself going after that, until Docker loses its patience. So it quits.
 */
import { channel } from "node:diagnostics_channel";
import type { Server } from "node:http";

import { defineNitroPlugin } from "@agent-native/core/server";

import { stopGently } from "../domain/stopping.js";

export default defineNitroPlugin(() => {
  // While developing, the server is closed and opened again in the same program.
  if (process.env.NODE_ENV !== "production") return;
  const asked = channel("http.server.request.start");
  // The first to be asked something is ours: Docker does, every few seconds.
  const first = (message: unknown) => {
    asked.unsubscribe(first);
    stopGently((message as { server: Server }).server, () => process.exit(0));
  };
  asked.subscribe(first);
});
