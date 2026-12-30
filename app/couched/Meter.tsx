/** How much of something is used up. Browsers each draw <meter> their own way, so this one is ours. */
export function Meter({
  value,
  max,
  says,
  tone = "",
}: {
  value: number;
  max: number;
  says: string;
  tone?: "" | "near" | "full";
}) {
  const used = Math.min(value, max);
  return (
    <div
      className={`meter ${tone}`}
      role="meter"
      aria-label={says}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={used}
      aria-valuetext={says}
    >
      <i style={{ width: `${max ? (used / max) * 100 : 100}%` }} />
    </div>
  );
}
