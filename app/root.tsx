import { appPath } from "@agent-native/core/client/api-path";
import { getLocaleInitScript } from "@agent-native/core/client/i18n";
import { getThemeInitScript } from "@agent-native/core/client/theme";
import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  redirect,
  Scripts,
  ScrollRestoration,
  useRouteError,
} from "react-router";
import type { LoaderFunctionArgs } from "react-router";

import { siteFrom } from "../server/domain/found";
import { LOOK_INIT_SCRIPT } from "./couched/look";
import { useNonce } from "./nonce";

/**
 * Couched is one page with an address for each session. The framework's own
 * pages (settings, chat, database…) are not part of it and go back to `/`. Server routes such
 * as sign-in and MCP are not pages and are not affected.
 */
export function loader({ request }: LoaderFunctionArgs) {
  // Asked for by a page already open, an address ends in .data, and the homepage is /_.data
  const pathname = new URL(request.url).pathname.replace(/(\/)_\.data$|\.data$/, "$1");
  if (!OURS.some((page) => page.test(pathname))) throw redirect(appPath("/"));
  return { site: siteFrom(process.env) };
}
const OURS = [
  /^\/$/,
  /^\/(session|chat)\/[^/]+$/,
  /^\/practice(\/[^/]+)?$/,
  /^\/admin(\/data)?$/,
  // Pages anyone can read (app/public-pages)
  /^\/how-it-works$/,
  /^\/privacy$/,
  /^\/skills(\/[^/]+)?$/,
].map((page) => new RegExp(page.source.replace("^", `^${appPath("/").replace(/\/$/, "")}`)));

/** Nothing to load again when the address changes. */
export const shouldRevalidate = () => false;

const THEME_INIT_SCRIPT = getThemeInitScript();
const LOCALE_INIT_SCRIPT = getLocaleInitScript();

export function Layout({ children }: { children: React.ReactNode }) {
  const nonce = useNonce();
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, interactive-widget=resizes-content"
        />
        <script
          nonce={nonce}
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }}
        />
        <script
          nonce={nonce}
          data-agent-native-locale-init
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: LOCALE_INIT_SCRIPT }}
        />
        <script
          nonce={nonce}
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: LOOK_INIT_SCRIPT }}
        />
        <meta name="theme-color" content="#0b0c0f" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black" />
        <meta name="apple-mobile-web-app-title" content="Couched" />
        <link rel="icon" type="image/png" sizes="96x96" href={appPath("/icon-96.png")} />
        <link rel="icon" type="image/svg+xml" href={appPath("/favicon.svg")} />
        <link rel="apple-touch-icon" href={appPath("/icon-180.png")} />
        <link rel="manifest" href={appPath("/manifest.json")} />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration nonce={nonce} />
        <Scripts nonce={nonce} />
      </body>
    </html>
  );
}

// Couched's page: no framework chrome, no analytics or consent prompt.
export default function Root() {
  return <Outlet />;
}

/** Says what to do, never what broke: that's for the log. */
export function ErrorBoundary() {
  const error = useRouteError();
  const missing = isRouteErrorResponse(error) && error.status === 404;
  return (
    <main style={{ padding: 32, fontFamily: "system-ui, sans-serif" }}>
      <h1>{missing ? "There’s nothing here" : "Something went wrong"}</h1>
      <p>
        {missing
          ? "The page may have been deleted."
          : "Nothing you’ve done is lost. Reload the page, or go back."}
      </p>
      <p>
        <a href="/">Back to Couched</a>
      </p>
    </main>
  );
}
