import { useEffect, useState } from "react";

/** Where a card opens as a sheet over the page, and where the panel beside the conversation opens over it. The same widths are in the stylesheets (styles/), mostly narrow.css. */
export const PHONE = 640;
export const ONE_COLUMN = 1100;

export function useNarrow(width: number = PHONE): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const query = window.matchMedia(`(max-width: ${width}px)`);
    const read = () => setNarrow(query.matches);
    read();
    query.addEventListener("change", read);
    return () => query.removeEventListener("change", read);
  }, [width]);
  return narrow;
}
