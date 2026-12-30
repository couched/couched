/** What a page tells search engines, and whoever shares a link to it. */
import type { MetaDescriptor } from "react-router";

import type { Site } from "../../server/domain/found";

/** Where React Router keeps what root.tsx loaded: the site's own address. */
type Matches = readonly ({ id: string; loaderData?: unknown } | undefined)[];
const siteIn = (matches: Matches): Site | null =>
  (matches.find((match) => match?.id === "root")?.loaderData as { site?: Site } | undefined)
    ?.site ?? null;

/** For pages that belong to someone: no title of their own to find, and nothing to list. */
export const PRIVATE: MetaDescriptor[] = [{ name: "robots", content: "noindex" }];

export function headOf(
  matches: Matches,
  page: {
    path: string;
    title: string;
    description: string;
    /** Facts about the page, in the words of schema.org. */
    facts?: (address: string) => Record<string, unknown>[];
  },
): MetaDescriptor[] {
  const site = siteIn(matches);
  const { path, title, description, facts } = page;
  const tags: MetaDescriptor[] = [
    { title },
    { name: "description", content: description },
    { property: "og:title", content: title },
    { property: "og:description", content: description },
    { property: "og:type", content: "website" },
    { property: "og:site_name", content: "Couched" },
    { name: "twitter:card", content: "summary_large_image" },
  ];
  if (!site) return tags;
  const { address, listed } = site;
  return [
    ...tags,
    ...(listed ? [] : PRIVATE),
    { tagName: "link", rel: "canonical", href: `${address}${path}` },
    { property: "og:url", content: `${address}${path}` },
    { property: "og:image", content: `${address}/share.png` },
    { property: "og:image:width", content: "1200" },
    { property: "og:image:height", content: "630" },
    { property: "og:image:alt", content: "Couched: practise therapy on AI patients" },
    ...(facts?.(address) ?? []).map((fact) => ({
      "script:ld+json": { "@context": "https://schema.org", ...fact },
    })),
  ] as MetaDescriptor[];
}

/** Where a page is, shown above its title in search results. */
export const trail = (address: string, steps: [name: string, path: string][]) => ({
  "@type": "BreadcrumbList",
  itemListElement: steps.map(([name, path], n) => ({
    "@type": "ListItem",
    position: n + 1,
    name,
    item: `${address}${path}`,
  })),
});
