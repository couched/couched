// Every font the Look button offers. A browser only downloads the one in use.
import "@fontsource-variable/atkinson-hyperlegible-next";
import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/jetbrains-mono";
import "@fontsource-variable/literata";
// What a patient does, in every look: a drawn italic, where most fonts here only slant.
import "@fontsource-variable/literata/wght-italic.css";
import "@fontsource-variable/nunito";
import "@fontsource-variable/onest";
import onest from "@fontsource-variable/onest/files/onest-latin-wght-normal.woff2?url";

/** The font nearly everyone sees, asked for at once: the text doesn't jump when it arrives. */
export const FIRST_FONT = {
  rel: "preload",
  as: "font",
  type: "font/woff2",
  href: onest,
  crossOrigin: "anonymous",
} as const;
