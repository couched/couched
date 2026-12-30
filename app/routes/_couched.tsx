import { type MetaArgs, useLoaderData } from "react-router";

import CouchedPage from "@/couched/CouchedPage";
import { FIRST_FONT } from "@/couched/fonts";
import { PersonCheckKey } from "@/couched/person-check";
import { headOf, PRIVATE } from "@/public-pages/head";

import { isStranger } from "../../server/security/nonce";
import { personCheck } from "../../server/security/person-check";

import contactStyles from "@/couched/contact.css?url";
import stylesheet from "@/couched/couched.css?url";

export const links = () => [
  FIRST_FONT,
  { rel: "stylesheet", href: stylesheet },
  { rel: "stylesheet", href: contactStyles },
];

export function meta({ location, matches }: MetaArgs) {
  if (location.pathname !== "/") return [{ title: "Couched" }, ...PRIVATE];
  return headOf(matches, {
    path: "/",
    title: "Practise therapy on AI patients | Couched",
    description:
      "Hold a session with an AI patient, then see how you did from a CBT, DBT, person-centred or psychodynamic view. For therapists, counsellors and students.",
    facts: (address) => [
      { "@type": "WebSite", name: "Couched", alternateName: "couched.ai", url: `${address}/` },
      {
        "@type": "WebApplication",
        name: "Couched",
        url: `${address}/`,
        description:
          "A client simulator: practise therapy sessions with AI patients and get feedback on your replies.",
        applicationCategory: "EducationalApplication",
        operatingSystem: "Any",
        isAccessibleForFree: true,
        offers: { "@type": "Offer", price: 0, priceCurrency: "USD" },
        audience: {
          "@type": "EducationalAudience",
          educationalRole: "Therapists, counsellors and psychology students",
        },
      },
    ],
  });
}

/** Whoever has no cookie from signing in can't be signed in, so the homepage needn't wait to find out. */
export const loader = () => ({
  stranger: isStranger(),
  turnstile: personCheck()?.siteKey ?? null,
});
/** Only the first page is made on the server. */
export const shouldRevalidate = () => false;

/** One page under every address, so moving between them never reloads it: the address says what is open. */
export default function Couched() {
  const { stranger, turnstile } = useLoaderData<typeof loader>();
  return (
    <PersonCheckKey value={turnstile}>
      <CouchedPage stranger={stranger} />
    </PersonCheckKey>
  );
}
