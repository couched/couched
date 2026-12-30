/** The top of the admin's pages, and under it the way between them. */
import { ActionError } from "../couched/api";
import { Logo } from "../couched/Logo";
import { LookButton } from "../couched/LookButton";

export function AdminBar({ at }: { at: "numbers" | "data" }) {
  const here = (page: typeof at) => (page === at ? ({ "aria-current": "page" } as const) : {});
  return (
    <>
      <header className="bar">
        <div className="bar-left">
          <a className="logo" href="/">
            <Logo />
          </a>
          <a className="back-home" href="/">
            <svg aria-hidden="true">
              <use href="#i-home" />
            </svg>
            Home
          </a>
        </div>
        <div className="right">
          <LookButton />
        </div>
      </header>
      <nav className="seg admin-tabs" aria-label="Admin">
        <a href="/admin" {...here("numbers")}>
          Numbers
        </a>
        <a href="/admin/data" {...here("data")}>
          Data
        </a>
      </nav>
    </>
  );
}

/** Not an admin, or not signed in: there is no such page. */
export const notForThem = (error: unknown): boolean =>
  error instanceof ActionError &&
  error.code !== "offline" &&
  ["not_found", "unauthenticated", "unauthorized"].includes(error.code ?? "not_found");
