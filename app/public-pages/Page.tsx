/** The frame around a page anyone can read: the same bar and look as the homepage. */
import type { ReactNode } from "react";

import { Icons } from "@/couched/Icons";
import { TopBar } from "@/couched/TopBar";

export function Page({ children }: { children: ReactNode }) {
  return (
    <div className="page reading">
      <div className="glow" aria-hidden="true" />
      <Icons />
      <TopBar>
        <a className="enter-in main" href="/">
          Try it
        </a>
      </TopBar>
      <main className="stage">
        <article className="public">{children}</article>
        <footer className="public-foot">
          <p>
            Written by Couched for practice, from published guidance. It isn’t clinical advice:
            follow your service’s policy and your supervisor.
          </p>
          <nav aria-label="More">
            <a href="/">Couched</a>
            <a href="/how-it-works">How it works</a>
            <a href="/skills">Skills</a>
            <a href="/privacy">Privacy</a>
            <a href="https://findahelpline.com" target="_blank" rel="noopener noreferrer">
              Find a helpline
            </a>
          </nav>
        </footer>
      </main>
    </div>
  );
}
