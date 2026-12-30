import { createToolkitAuthPlugin } from "@agent-native/toolkit/app/auth/server";

/**
 * People sign in on Couched's own page. Only someone connecting an assistant
 * over MCP sees the framework's sign-in, so it gets Couched's colours and mark.
 */
const COUCHED_LOOK = `<style>
  :root { color-scheme: dark; }
  html body, html .auth-page { background: #0b0c0f !important; color: #f2f3f5 !important; }
  .grid-backdrop, .locale-picker, .hosted-sign-in-mark { display: none !important; }
  .hosted-sign-in-card { border: 1px solid rgba(255, 255, 255, .09) !important; border-radius: 26px !important; background: #121419 !important; box-shadow: none !important; }
  .hosted-sign-in-card::before { content: ""; display: block; width: 48px; height: 48px; margin: 0 auto 14px; background: url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2064%2064%22%3E%3Crect%20width%3D%2264%22%20height%3D%2264%22%20rx%3D%2215%22%20fill%3D%22%2314161b%22%2F%3E%3Cpath%20d%3D%22M42.5%2024.5A13.5%2013.5%200%201%200%2042.5%2039.5%22%20fill%3D%22none%22%20stroke%3D%22%23f2f3f5%22%20stroke-width%3D%228.5%22%2F%3E%3C%2Fsvg%3E") center / contain; }
  .hosted-sign-in-card h1 { color: #f2f3f5 !important; font-weight: 650 !important; }
  .hosted-sign-in-card :is(.subtitle, label, .tab) { color: #959ba6 !important; }
  .auth-tabs { border-radius: 14px !important; background: #0c0d11 !important; }
  .auth-tabs .tab { border-color: transparent !important; border-radius: 11px !important; background: none !important; }
  .auth-tabs .tab.active { background: rgba(255, 255, 255, .1) !important; color: #f2f3f5 !important; }
  .hosted-sign-in-card input { border: 1px solid rgba(255, 255, 255, .17) !important; border-radius: 12px !important; background: #0c0d11 !important; color: #f2f3f5 !important; }
  .hosted-sign-in-card input::placeholder { color: #959ba6 !important; }
  .hosted-sign-in-card form > button { border: 0 !important; border-radius: 99px !important; background: #f2f3f5 !important; color: #0b0c0f !important; font-weight: 650 !important; }
</style>`;

export default createToolkitAuthPlugin({
  workspaceAppPublicPaths: ["/", "/session", "/practice", "/chat", "/admin"],
  // Couched serves its own page, with sign-up in the thread.
  rootAuth: false,
  authHeadHtml: COUCHED_LOOK,
  // Remove this option to use built-in marketing, or supply an object for custom copy.
  marketing: false,
});
