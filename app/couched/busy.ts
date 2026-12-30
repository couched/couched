import { createContext } from "react";

/** Is the Coach in the middle of something? The buttons inside its messages wait for that, however old the message. */
export const Busy = createContext(false);
