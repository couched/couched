/** Every icon, once. They are drawn by name: `<use href="#i-send" />`. */
export function Icons() {
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
      <symbol id="i-send" viewBox="0 0 16 16">
        <path
          d="M8 13V3M3.5 7.5 8 3l4.5 4.5"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </symbol>
      {/* Drawn, as the character would fetch a font of its own */}
      <symbol id="i-more" viewBox="0 0 16 16">
        <g fill="currentColor">
          <circle cx="3" cy="8" r="1.35" />
          <circle cx="8" cy="8" r="1.35" />
          <circle cx="13" cy="8" r="1.35" />
        </g>
      </symbol>
      <symbol id="i-home" viewBox="0 0 16 16">
        <path
          d="M2.8 7.4 8 3l5.2 4.4M4.3 6.6v6.1h7.4V6.6"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </symbol>
      <symbol id="i-undo" viewBox="0 0 16 16">
        <path
          d="M6 3 3 6l3 3M3.4 6H10a3.2 3.2 0 0 1 0 6.4H7"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </symbol>
      <symbol id="i-key" viewBox="0 0 16 16">
        <circle cx="5.4" cy="10.6" r="2.7" stroke="currentColor" strokeWidth="1.5" fill="none" />
        <path
          d="m7.4 8.6 5.4-5.4M10.4 5.6l1.8 1.8"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </symbol>
      <symbol id="i-letter" viewBox="0 0 16 16">
        <path
          d="M2.8 4h10.4v8H2.8zM3 4.4l5 4.2 5-4.2"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </symbol>
      <symbol id="i-chart" viewBox="0 0 16 16">
        <path
          d="M3.5 12.5v-3M8 12.5v-9M12.5 12.5V7"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          fill="none"
        />
      </symbol>
      <symbol id="i-out" viewBox="0 0 16 16">
        <path
          d="M6.5 3H3.8v10h2.7M7 8h6M10.5 5.5 13 8l-2.5 2.5"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </symbol>
      <symbol id="i-look" viewBox="0 0 16 16">
        <circle cx="8" cy="8" r="5.6" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M8 2.4a5.6 5.6 0 0 1 0 11.2z" fill="currentColor" stroke="none" />
      </symbol>
      <symbol id="i-back" viewBox="0 0 16 16">
        <path
          d="M10 3.5 5.5 8l4.5 4.5"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </symbol>
      <symbol id="i-list" viewBox="0 0 16 16">
        <path
          d="M3 4.5h10M3 8h10M3 11.5h10"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </symbol>
      <symbol id="i-trash" viewBox="0 0 16 16">
        <path
          d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.2h5.8l.6-8.2M6.9 7v3.3M9.1 7v3.3"
          stroke="currentColor"
          strokeWidth="1.3"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </symbol>
      <symbol id="i-play" viewBox="0 0 16 16">
        <path
          d="M3.2 1.6v12.8L14.4 8z"
          fill="currentColor"
          stroke="currentColor"
          strokeLinejoin="round"
        />
      </symbol>
      <symbol id="i-pause" viewBox="0 0 16 16">
        <path
          d="M5 2.5v11M11 2.5v11"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
      </symbol>
      <symbol id="i-sound" viewBox="0 0 16 16">
        <path d="M2 6v4h2.6L8 13V3L4.6 6z" fill="currentColor" />
        <path
          d="M10.4 5.6a3.4 3.4 0 0 1 0 4.8M12.4 3.6a6.2 6.2 0 0 1 0 8.8"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
          fill="none"
        />
      </symbol>
      <symbol id="i-silent" viewBox="0 0 16 16">
        <path d="M2 6v4h2.6L8 13V3L4.6 6z" fill="currentColor" />
        <path
          d="m10.6 6 4 4M14.6 6l-4 4"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </symbol>
      <symbol id="i-close" viewBox="0 0 16 16">
        <path
          d="m3.5 3.5 9 9M12.5 3.5l-9 9"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </symbol>
      <symbol id="i-github" viewBox="0 0 16 16">
        <path
          d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8"
          fill="currentColor"
        />
      </symbol>
    </svg>
  );
}
