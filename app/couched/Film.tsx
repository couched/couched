/**
 * The film on the homepage. A quiet button under the box; pressed, the film
 * flies out of it and becomes a cinema, and its own colours light the page
 * around it. When it ends it goes back to where it came from.
 */
import {
  type KeyboardEvent,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";

import { clock, FILM, jump, seenOf } from "./film";

const lessMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/** The browser may say no: to sound, or to anything playing by itself. */
const play = (video: HTMLVideoElement) => Promise.resolve(video.play());

export function Film() {
  const small = useRef<HTMLSpanElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  // Its first picture is there before it's pressed, as the film itself takes a moment to come.
  useEffect(() => {
    new Image().src = FILM.poster;
  }, []);

  return (
    <>
      <button
        ref={opener}
        className={`film-open${open ? " away" : ""}`}
        type="button"
        onClick={() => {
          // At once: a browser only lets sound start while the press is still going on.
          flushSync(() => setOpen(true));
          fillScreen();
        }}
      >
        <span className="film-play" ref={small}>
          <svg aria-hidden="true">
            <use href="#i-play" />
          </svg>
        </span>
        <span className="film-says">
          See it in action
          <small>{clock(FILM.seconds)}</small>
        </span>
      </button>
      {open ? (
        <Cinema
          from={small}
          onClose={() => {
            if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
            flushSync(() => setOpen(false));
            opener.current?.focus({ preventScroll: true });
          }}
        />
      ) : null}
    </>
  );
}

interface CinemaProps {
  /** What it comes out of, and goes back into. */
  from: React.RefObject<HTMLElement | null>;
  onClose: () => void;
}

function Cinema({ from, onClose }: CinemaProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const light = useRef<HTMLCanvasElement>(null);
  const [leaving, setLeaving] = useState(false);
  const [now, setNow] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [muted, setMuted] = useState(false);
  /** The buttons step aside while it plays and nobody moves. */
  const [still, setStill] = useState(false);
  const moved = useRef(0);

  useLayoutEffect(() => {
    const el = dialog.current;
    const shown = video.current;
    if (!el || !shown) return;
    el.showModal();
    play(shown).catch(() => {
      shown.muted = true;
      return play(shown).catch(() => setPlaying(false));
    });
    fly(screen.current, from.current, "out");
    return () => {
      shown.pause();
      el.close();
    };
  }, [from]);

  const frame = useEffectEvent(() => {
    if (!video.current) return;
    setNow(video.current.currentTime);
    if (!lessMotion()) glow(light.current, video.current);
    setStill(!video.current.paused && performance.now() - moved.current > 2600);
  });
  useEffect(() => {
    moved.current = performance.now();
    let id = requestAnimationFrame(function next() {
      frame();
      id = requestAnimationFrame(next);
    });
    return () => cancelAnimationFrame(id);
  }, []);

  function leave() {
    if (leaving) return;
    setLeaving(true);
    video.current?.pause();
    const back = fly(screen.current, from.current, "back");
    if (back) back.finished.then(onClose, onClose);
    else onClose();
  }
  function toggle() {
    const shown = video.current;
    if (!shown) return;
    if (shown.paused) void play(shown).catch(() => undefined);
    else shown.pause();
  }
  function goTo(seconds: number) {
    if (video.current) video.current.currentTime = seconds;
  }
  function onKeyDown(event: KeyboardEvent) {
    moved.current = performance.now();
    const way = event.key === "ArrowLeft" ? "back" : event.key === "ArrowRight" ? "on" : null;
    if (way && video.current) goTo(jump(FILM, video.current.currentTime, way));
  }
  const stir = () => {
    moved.current = performance.now();
  };

  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- the arrow keys skip; everything they do has a button too
    <dialog
      ref={dialog}
      className={`cinema${leaving ? " leaving" : still ? " still" : ""}`}
      aria-label="Couched in action"
      style={{ "--shape": FILM.shape } as React.CSSProperties}
      onCancel={(event) => {
        event.preventDefault();
        leave();
      }}
      onKeyDown={onKeyDown}
      onPointerMove={stir}
      onPointerDown={stir}
    >
      <canvas className="cinema-light" ref={light} width={32} height={18} aria-hidden="true" />
      <button
        className="cinema-beside"
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        onClick={leave}
      />
      <div
        className="cinema-screen"
        ref={screen}
        style={{ backgroundImage: `url(${FILM.poster})` }}
      >
        {/* oxlint-disable-next-line jsx-a11y/media-has-caption, jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- there is only music, everything is told in words on the screen; the button below does the same */}
        <video
          ref={video}
          src={FILM.src}
          playsInline
          onClick={toggle}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onVolumeChange={(event) => setMuted(event.currentTarget.muted)}
          onEnded={leave}
        />
      </div>
      <div className="cinema-under">
        {/* oxlint-disable-next-line jsx-a11y/no-autofocus -- a dialog puts the keyboard somewhere; this is what Space should do */}
        <button type="button" autoFocus onClick={toggle} aria-label={playing ? "Pause" : "Play"}>
          <svg aria-hidden="true">
            <use href={playing ? "#i-pause" : "#i-play"} />
          </svg>
        </button>
        <div className="cinema-parts">
          {seenOf(FILM, now).map(({ title, long, seen }, i) => (
            <button
              key={title}
              type="button"
              aria-label={title}
              style={{ flexGrow: long, "--seen": seen } as React.CSSProperties}
              onClick={() => goTo(FILM.parts[i]?.at ?? 0)}
            >
              <i />
              <span aria-hidden="true">{title}</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          aria-label={muted ? "Turn the sound on" : "Turn the sound off"}
          onClick={() => {
            if (video.current) video.current.muted = !video.current.muted;
          }}
        >
          <svg aria-hidden="true">
            <use href={muted ? "#i-silent" : "#i-sound"} />
          </svg>
        </button>
      </div>
      <button className="cinema-close" type="button" aria-label="Close" onClick={leave}>
        <svg aria-hidden="true">
          <use href="#i-close" />
        </svg>
      </button>
    </dialog>
  );
}

/**
 * On a phone: without the browser's own bars, and sideways. Where the browser
 * won't turn the screen, as on an iPhone, the page turns the film (film.css).
 */
function fillScreen() {
  const page = document.documentElement;
  const phone =
    "(pointer: coarse) and (max-width: 600px), (pointer: coarse) and (max-height: 500px)";
  if (!page.requestFullscreen || !window.matchMedia(phone).matches) return;
  const turn = screen.orientation as ScreenOrientation & { lock?: (to: string) => Promise<void> };
  void page
    .requestFullscreen({ navigationUI: "hide" })
    .then(() => turn.lock?.("landscape"))
    .catch(() => undefined);
}

/** Out of the button, or back into it. Nothing moves for people who prefer that. */
function fly(shown: HTMLElement | null, small: HTMLElement | null, way: "out" | "back") {
  if (!shown?.animate || !small || lessMotion()) return null;
  const a = small.getBoundingClientRect();
  const b = shown.getBoundingClientRect();
  const right = a.left + a.width / 2 - (b.left + b.width / 2);
  const down = a.top + a.height / 2 - (b.top + b.height / 2);
  // Where the page turned the film, its own right is the screen's down. It leaves the button upright.
  const turned = b.height > b.width;
  const [x, y] = turned ? [down, -right] : [right, down];
  const there = `perspective(1400px) translate(${x}px, ${y}px) scale(${a.width / shown.offsetWidth}) rotateZ(${turned ? -90 : 0}deg) rotateX(14deg) rotateY(-18deg)`;
  const here =
    "perspective(1400px) translate(0px, 0px) scale(1) rotateZ(0deg) rotateX(0deg) rotateY(0deg)";
  return shown.animate(
    way === "out"
      ? [{ transform: there }, { transform: here }]
      : [
          { transform: here, opacity: 1 },
          { opacity: 1, offset: 0.8 },
          { transform: there, opacity: 0 },
        ],
    {
      duration: way === "out" ? 760 : 460,
      easing: way === "out" ? "cubic-bezier(0.16, 1, 0.3, 1)" : "cubic-bezier(0.5, 0, 0.2, 1)",
      fill: way === "out" ? "none" : "forwards",
    },
  );
}

/**
 * The light around the film. Beside it, the whole picture in a few big dots,
 * each frame laid faintly over the last, so its colours flow and never flash.
 * Where the film reaches two edges of the screen, what's left on the other two
 * goes on in the colours of the film's own edge, so you can't see where it ends.
 */
function glow(canvas: HTMLCanvasElement | null, video: HTMLVideoElement) {
  const paint = canvas?.getContext("2d");
  if (!canvas || !paint || video.readyState < 2) return;
  const { width, height } = canvas;
  const { videoWidth: w, videoHeight: h } = video;
  const room = canvas.parentElement ?? document.documentElement;
  const across = video.clientWidth >= room.clientWidth - 1;
  if (!across && video.clientHeight < room.clientHeight - 1) {
    paint.globalAlpha = 0.09;
    paint.drawImage(video, 0, 0, width, height);
    return;
  }
  paint.globalAlpha = 1;
  if (across) {
    paint.drawImage(video, 0, h * 0.02, w, h * 0.02, 0, 0, width, height / 2);
    paint.drawImage(video, 0, h * 0.96, w, h * 0.02, 0, height / 2, width, height / 2);
  } else {
    paint.drawImage(video, w * 0.02, 0, w * 0.02, h, 0, 0, width / 2, height);
    paint.drawImage(video, w * 0.96, 0, w * 0.02, h, width / 2, 0, width / 2, height);
  }
}
