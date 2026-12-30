import { useCallback, useEffect, useRef } from "react";

/**
 * For answers that may come too late. Call it when something is asked for; what
 * it returns says whether that is still the latest thing asked for, and that
 * the component is still there.
 *
 *     const still = latest();
 *     const session = await api.getSession(id);
 *     if (still()) show(session);
 */
export function useLatest(): () => () => boolean {
  const run = useRef(0);
  // Read when it goes, not when it came: whatever was asked for last is dropped.
  useEffect(
    () => () => {
      run.current++;
    },
    [],
  );
  return useCallback(() => {
    const mine = ++run.current;
    return () => mine === run.current;
  }, []);
}
