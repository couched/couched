import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { brotliCompressSync, gzipSync } from "node:zlib";

import { agentNative } from "@agent-native/core/vite";
import { reactRouter } from "@react-router/dev/vite";
import { defineConfig, type Plugin } from "vite";

/**
 * A page left open keeps running the old code after a hot update, so reload it.
 */
const reloadOpenPages: Plugin = {
  name: "couched:reload-open-pages",
  hotUpdate({ file }) {
    if (this.environment.name !== "client" || !/\/app\/couched\/.+\.tsx?$/.test(file)) return;
    this.environment.hot.send({ type: "full-reload" });
    return [];
  },
};

/**
 * Puts a compressed copy beside each script and style, and the server sends the
 * one a browser can read: quick behind any proxy, whatever that proxy does.
 * Nitro's own `compressPublicAssets` can't do it: the framework copies these
 * files in after Nitro has compressed. Last of all, so what's compressed is final.
 */
const compressForBrowsers: Plugin = {
  name: "couched:compress-for-browsers",
  apply: "build",
  buildApp: {
    order: "post",
    async handler({ environments }) {
      const folder = environments["client"]?.config.build.outDir;
      if (!folder) throw new Error("There is no page build to compress.");
      for (const name of readdirSync(folder, { recursive: true, encoding: "utf8" })) {
        if (!/\.(js|css|svg)$/.test(name)) continue;
        const file = join(folder, name);
        const whole = readFileSync(file);
        if (whole.length < 1024) continue; // Too small to be worth it.
        writeFileSync(`${file}.br`, brotliCompressSync(whole));
        writeFileSync(`${file}.gz`, gzipSync(whole, { level: 9 }));
      }
    },
  },
};

export default defineConfig({
  optimizeDeps: { entries: ["app/entry.client.tsx", "app/root.tsx", "app/routes/_couched.tsx"] },
  plugins: [
    reloadOpenPages,
    reactRouter(),
    agentNative({ ssrStubs: ["shiki"] }),
    compressForBrowsers,
  ],
});
