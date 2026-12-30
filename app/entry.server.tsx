import {
  createDocumentRequestHandler,
  streamTimeout,
} from "@agent-native/core/server/entry-server";
import type { ComponentProps } from "react";
import { ServerRouter } from "react-router";

import { pageNonce } from "../server/security/nonce";
import { Nonce } from "./nonce";

type Handle = ReturnType<typeof createDocumentRequestHandler>;

/** The framework's render, with this page's nonce on every script React writes. */
export default function handleDocumentRequest(...request: Parameters<Handle>) {
  const nonce = pageNonce();
  const WithNonce = (props: ComponentProps<typeof ServerRouter>) => (
    <Nonce.Provider value={nonce}>
      <ServerRouter {...props} {...(nonce ? { nonce } : {})} />
    </Nonce.Provider>
  );
  return createDocumentRequestHandler(WithNonce)(...request);
}

export { streamTimeout };
