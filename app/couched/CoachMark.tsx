/** The Coach: someone listening. Three circles on one centre, with room around them so no edge is cut. */
export const CoachMark = () => (
  <svg className="mark" viewBox="-2 -2 36 36" aria-hidden="true">
    {[16, 11, 5].map((r) => (
      <circle key={r} cx="16" cy="16" r={r} />
    ))}
  </svg>
);
