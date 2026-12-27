import { useEffect, useState } from "preact/hooks";
import { calm } from "../core/motion";

/** A number that runs from one value to another once, slowing down at the end. */
export function Rolling({ from, to, ms = 900 }: { from: number; to: number; ms?: number }) {
  const [value, setValue] = useState(calm() ? to : from);
  useEffect(() => {
    if (value === to || calm()) return setValue(to);
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const x = Math.min(1, Math.max(0, now - start) / ms);
      setValue(Math.round(from + (to - from) * (1 - (1 - x) ** 4)));
      if (x < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [to]);
  return <><span aria-hidden="true">{value}</span><span class="sr">{to}</span></>;
}
