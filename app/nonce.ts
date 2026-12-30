import { createContext, useContext } from "react";

/** The page's nonce while it is rendered on the server; nothing in the browser, which hides it. */
export const Nonce = createContext<string | undefined>(undefined);
export const useNonce = () => useContext(Nonce);
