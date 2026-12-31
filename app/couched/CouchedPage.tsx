/**
 * Couched's one page. Signed out: the homepage, whose box turns into the chat
 * when an account is needed. Signed in: Home. Whoever may be signed in sees
 * nothing until we know, so the page never shows one and then jumps to the
 * other. A stranger, and a search engine, gets the homepage at once.
 */
import { useCallback, useEffect, useEffectEvent, useState } from "react";
import { useLocation, useNavigate } from "react-router";

import { addressOf, skillIn } from "./address";
import { askAhead, type WhoIsHere, whoIsHere } from "./api";
import { Contact } from "./Contact";
import { Home } from "./Home";
import { Icons } from "./Icons";
import { morph } from "./morph";
import { useNewest } from "./newest";
import { TopBar } from "./TopBar";
import { type Tint, Welcome } from "./Welcome";

export default function CouchedPage({ stranger }: { stranger: boolean }) {
  const [who, setWho] = useState<WhoIsHere | null>(null);
  const [contact, setContact] = useState(false);
  const { pathname } = useLocation();
  useNewest();
  const look = useCallback(() => {
    setWho(null);
    void whoIsHere().then(setWho);
  }, []);
  useEffect(look, [look]);
  const arrive = useEffectEvent(() => {
    const at = addressOf(pathname);
    if (!stranger) askAhead(at.at === "session" ? at.id : null);
  });
  useEffect(() => arrive(), []);

  const email = who && typeof who === "object" ? who.email : null;
  return (
    <>
      {email ? (
        <Home email={email} onContact={() => setContact(true)} />
      ) : who === "unknown" ? (
        <NoAnswer onRetry={look} />
      ) : (
        <SignedOut
          known={who === "nobody"}
          shown={stranger || who === "nobody"}
          onIn={(address) => setWho({ email: address })}
          onContact={() => setContact(true)}
        />
      )}
      {contact ? <Contact email={email ?? ""} onClose={() => setContact(false)} /> : null}
    </>
  );
}

function SignedOut({
  known,
  shown,
  onIn,
  onContact,
}: {
  known: boolean;
  shown: boolean;
  onIn: (email: string) => void;
  onContact: () => void;
}) {
  const [text, setText] = useState("");
  const [tint, setTint] = useState<Tint>("ruth");
  /** Signing up or logging in, in the chat. */
  const [auth, setAuth] = useState<"up" | "in" | null>(null);
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  // Everything but the homepage belongs to someone. Only a skill they came to practise is kept for after.
  useEffect(() => {
    if (known && pathname !== "/" && !skillIn(search)) void navigate("/", { replace: true });
  }, [known, pathname, search, navigate]);
  // The link in the server's log is for making the admin's account.
  useEffect(() => {
    if (new URLSearchParams(search).has("setup")) setAuth("up");
  }, [search]);

  const askAccount = (kind: "up" | "in") => morph(() => setAuth(kind));
  return (
    <div className={`page ${tint}`}>
      <div className="glow" aria-hidden="true" />
      <Icons />
      <TopBar pending={!shown}>
        <button className="enter-in" type="button" onClick={() => askAccount("in")}>
          Log in
        </button>
        <button className="enter-in main" type="button" onClick={() => askAccount("up")}>
          Sign up
        </button>
      </TopBar>
      <main className={`stage${shown ? "" : " pending"}`}>
        {/* Whatever was written here stays here: signing in always opens a clean home. */}
        <Welcome
          text={text}
          onText={setText}
          onTint={setTint}
          auth={auth}
          onAuth={askAccount}
          onAuthed={(email) => morph(() => onIn(email))}
          onBack={() => morph(() => setAuth(null))}
          onContact={onContact}
        />
      </main>
    </div>
  );
}

/** The server didn't answer, so there is no telling whether they're signed in. */
function NoAnswer({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="page quiet">
      <div className="glow" aria-hidden="true" />
      <Icons />
      <TopBar />
      <main className="stage">
        <section className="welcome">
          <h1>Couldn&rsquo;t connect</h1>
          <p className="sub">Couched isn&rsquo;t answering. Nothing is lost.</p>
          <button className="btn" type="button" onClick={onRetry}>
            Try again
          </button>
        </section>
      </main>
    </div>
  );
}
