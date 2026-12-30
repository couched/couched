/**
 * Being found by search engines. Off unless whoever runs the site turns it on:
 * a copy for a clinic or a course has no business in search results, and copies
 * with the same words would compete with each other.
 */
export interface Site {
  /** The address people open, without a slash at the end. */
  address: string;
  /** Whether search engines may list it. */
  listed: boolean;
}

export function siteFrom(env: Record<string, string | undefined>): Site {
  const address = (env.COUCHED_URL || `http://localhost:${env.COUCHED_PORT || 4280}`).replace(
    /\/+$/,
    "",
  );
  return {
    address,
    listed:
      /^(on|yes|true|1)$/i.test(env.COUCHED_SEARCH?.trim() ?? "") && address.startsWith("https://"),
  };
}

/**
 * What search engines may read: everything, or nothing. Private pages say so
 * themselves (noindex): closed off here, a search engine couldn't read that they
 * do, and might still list the address.
 */
export const robotsTxt = ({ address, listed }: Site): string =>
  listed
    ? `User-agent: *\nAllow: /\n\nSitemap: ${address}/sitemap.xml\n`
    : "User-agent: *\nDisallow: /\n";

export const sitemapXml = ({ address }: Site, paths: readonly string[]): string =>
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths.map((path) => `  <url><loc>${address}${path}</loc></url>`).join("\n")}
</urlset>
`;
