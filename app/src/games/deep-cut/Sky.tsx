import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { POINTS } from "../../../../shared/deep-cut";
import { calm } from "../../core/motion";
import { t } from "../../i18n/en";

/** Height of one layer of the sky, in pixels. */
const BAND = 420;
const REST = 16;
const line = (tier: number) => 130 + tier * BAND;
const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);

interface Props {
  /** The layer the rocket belongs in now; 0 is the launch pad. */
  tier: number;
  /** Fly there, instead of simply being there. */
  fly: boolean;
  onPass?: (tier: number) => void;
  onArrive?: () => void;
}

/** One tall drawing of the sky that slides down while the rocket goes up. Only transforms move, so cheap phones keep up. */
export function Sky({ tier, fly, onPass, onArrive }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const rocket = useRef<HTMLDivElement>(null);
  const at = useRef(fly ? 0 : tier);
  const [phase, setPhase] = useState<"still" | "up" | "down">("still");

  const draw = () => {
    if (!box.current || !world.current || !rocket.current) return;
    const p = at.current;
    const height = box.current.clientHeight;
    const cruise = Math.max(REST, height * 0.54);
    const first = Math.max(0, line(1) - cruise);
    const shift = p <= 1 ? first * p * p : first + (p - 1) * BAND;
    world.current.style.transform = `translate3d(0, ${shift}px, 0)`;
    rocket.current.style.transform = `translate3d(0, ${-(REST + (cruise - REST) * Math.min(1, p) - (p > 0 ? 38 * Math.min(1, p) : 0))}px, 0)`;
  };

  useLayoutEffect(() => {
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    const from = at.current;
    const up = tier > from;
    if (from === tier || calm() || (up && !fly)) {
      at.current = tier;
      setPhase("still");
      draw();
      if (fly) onArrive?.();
      return;
    }
    setPhase(up ? "up" : "down");
    const start = performance.now();
    const time = up ? 900 + tier * 430 : 550;
    let passed = 0;
    let frame = requestAnimationFrame(function move(now) {
      const x = Math.min(1, Math.max(0, now - start) / time);
      at.current = from + (tier - from) * ease(x);
      draw();
      if (up && Math.floor(at.current + 0.02) > passed) onPass?.((passed = Math.floor(at.current + 0.02)));
      if (x < 1) return void (frame = requestAnimationFrame(move));
      at.current = tier;
      draw();
      setPhase("still");
      if (up) onArrive?.();
    });
    return () => cancelAnimationFrame(frame);
  }, [tier]);

  return (
    <div class={`sky ${phase} ${tier ? "high" : ""}`} ref={box} aria-hidden="true">
      <div class="world" ref={world} style={{ height: `${line(6) + 700}px` }}>
        <Scenery />
        {t.deepCut.tiers.map((name, i) => (
          <p key={name} class="level" style={{ bottom: `${line(i + 1)}px` }}><span>{name}</span><b>{POINTS[i]}</b></p>
        ))}
        <div class="smoke">{[0, 1, 2, 3, 4, 5].map((i) => <i key={i} style={{ "--i": i }} />)}</div>
      </div>
      <div class="streaks">{[8, 21, 34, 66, 79, 92].map((x, i) => <i key={x} style={{ left: `${x}%`, "--i": i }} />)}</div>
      <div class="rocket" ref={rocket}>
        <svg viewBox="0 0 60 116">
          <path class="flame" d="M20 78h20c1 14-4 24-10 36-6-12-11-22-10-36Z" fill="#ffcf4d" />
          <path class="flame in" d="M25 78h10c0 8-2 14-5 21-3-7-5-13-5-21Z" fill="#c23018" />
          <path d="M14 48C4 54 2 66 3 82l15-10ZM46 48c10 6 12 18 11 34L42 72Z" fill="#c23018" />
          <path d="M30 2c12 10 17 24 17 40 0 14-3 26-7 36H20c-4-10-7-22-7-36C13 26 18 12 30 2Z" fill="#fff" />
          <path d="M30 2c6 5 10.500 11 13.300 18H16.700C19.500 13 24 7 30 2Z" fill="#c23018" />
          <circle cx="30" cy="38" r="8.500" fill="#231a12" /><circle cx="30" cy="38" r="5.500" fill="#9cc0ff" />
        </svg>
      </div>
    </div>
  );
}

/** Drawn from the ground up: y = 0 is the ground, every layer is 420 high. */
function Scenery() {
  const y = (up: number) => 3350 - up;
  const cloud = (x: number, up: number, s: number, o = 1) => (
    <path key={`${x}/${up}`} transform={`translate(${x} ${y(up)}) scale(${s})`} opacity={o} fill="#fff" d="M18 40a18 18 0 0 1 3-35A26 26 0 0 1 70 0a20 20 0 0 1 28 14 14 14 0 0 1-2 26Z" />
  );
  const stars = Array.from({ length: 90 }, (_, i) => {
    const up = 1420 + ((i * 611) % 1900);
    return <circle key={i} cx={(i * 137) % 400} cy={y(up)} r={i % 7 ? 1.3 : 2.4} fill={i % 5 ? "#fff" : "#ffcf4d"} opacity={Math.min(1, (up - 1380) / 500)} />;
  });
  const tree = (x: number, s: number, color: string) => (
    <g key={x} transform={`translate(${x} ${y(0)}) scale(${s})`}><path d="M-5 0h10v-60H-5Z" fill="#5a3a22" /><path d="M0-300-46-170h22L-62-90h30L-74-26H74L32-90h30L24-170h22Z" fill={color} /></g>
  );
  const galaxy = (x: number, up: number, s: number, turn: number, color: string) => (
    <g key={up} transform={`translate(${x} ${y(up)}) rotate(${turn}) scale(${s} ${s * 0.45})`} fill="none" stroke={color} stroke-linecap="round">
      <path d="M0 0c22-30 70-14 66 24S6 92-46 66" stroke-width="11" /><path d="M0 0c-22 30-70 14-66-24S-6-92 46-66" stroke-width="11" />
      <circle r="17" fill="#fff3cf" stroke="none" />
    </g>
  );
  return (
    <svg class="scenery" viewBox="0 0 400 3350" preserveAspectRatio="xMidYMax slice">
      {stars}
      {/* Orbit: the edge of the Earth, a satellite */}
      <path d={`M-200 ${y(1470)}Q200 ${y(1640)} 600 ${y(1470)}V${y(1400)}Q200 ${y(1580)}-200 ${y(1400)}Z`} fill="#6fb3ff" opacity=".35" />
      <g transform={`translate(318 ${y(1900)}) rotate(-24)`}><path d="M-52-12h34v24h-34ZM18-12h34v24H18Z" fill="#5e9bf0" /><path d="M-35-12v24M35-12v24M-52 0h34M18 0h34" stroke="#12295c" stroke-width="2" /><path d="M-18-3h36v6h-36Z" fill="#dfe8f6" /><rect x="-11" y="-17" width="22" height="34" rx="4" fill="#ffcf4d" /></g>
      <g transform={`translate(66 ${y(1690)})`}><circle r="30" fill="#dfe3ee" /><circle cx="-9" cy="-8" r="7" fill="#b9c1d6" /><circle cx="11" cy="7" r="5" fill="#b9c1d6" /><circle cx="6" cy="-15" r="3.500" fill="#b9c1d6" /></g>
      {/* Interstellar: a ringed planet, a comet */}
      <g transform={`translate(76 ${y(2330)}) rotate(-16)`}><circle r="40" fill="#e8793f" /><path d="M-38-12a40 40 0 0 1 76 0ZM-37 16h74a40 40 0 0 1-9 12h-56a40 40 0 0 1-9-12Z" fill="#c23018" /><path d="M-38 6C-90 22-66 32 0 18S92-18 38-10" fill="none" stroke="#ffcf4d" stroke-width="7" stroke-linecap="round" /></g>
      <g transform={`translate(330 ${y(2090)})`}><path d="M0 0 92-62 12 12Z" fill="#9cc0ff" opacity=".6" /><circle r="10" fill="#fff" /></g>
      <circle cx="342" cy={y(2440)} r="17" fill="#5fc4a0" />
      {/* Intergalactic */}
      {galaxy(82, 2760, 1, -22, "#f3a6c6")}
      {galaxy(322, 2600, 0.6, 30, "#9cc0ff")}
      {galaxy(330, 3010, 0.85, 12, "#ffcf4d")}
      {galaxy(70, 3140, 0.5, 48, "#5fc4a0")}
      {/* Stratosphere: a weather balloon, thin clouds, a plane below */}
      <g transform={`translate(76 ${y(1480)})`}><path d="M0 0c-26 0-40 18-40 40 0 24 22 40 34 56H6c12-16 34-32 34-56C40 18 26 0 0 0Z" fill="#c23018" /><path d="M0 0c-9 8-13 24-13 40 0 24 7 40 9 56h8c2-16 9-32 9-56 0-16-4-32-13-40Z" fill="#ffcf4d" /><path d="M-5 96-8 122M5 96l3 26" stroke="#fff" stroke-width="2" /><rect x="-11" y="122" width="22" height="16" rx="3" fill="#5a3a22" /></g>
      <path d={`M250 ${y(1290)}h130M226 ${y(1276)}h84M10 ${y(1190)}h96`} stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".5" />
      <g transform={`translate(316 ${y(1090)}) scale(1.100)`}><path d="M-60 4C-60-10-40-12-20-12h62l22-26h12l-6 34C70 6 44 10 0 10h-40C-54 10-60 10-60 4Z" fill="#fff" /><path d="M-6-2h26l32 34H38Z" fill="#c8d8f1" /><path d="M-44-6h10v5h-12Z" fill="#1a4b98" /></g>
      {/* Clouds */}
      {[cloud(-30, 960, 1.5), cloud(262, 900, 1.4, 0.9), cloud(20, 780, 1, 0.75), cloud(292, 720, 1.1, 0.85), cloud(-24, 640, 0.9, 0.6), cloud(300, 1010, 0.7, 0.6)]}
      {/* The ground */}
      <path d={`M-10 ${y(0)}V${y(96)}Q90 ${y(168)} 210 ${y(104)}T410 ${y(120)}V${y(0)}Z`} fill="#1f7a5b" />
      {[tree(28, 1.75, "#0b5a41"), tree(376, 1.95, "#0b5a41"), tree(96, 0.95, "#08432f"), tree(306, 0.85, "#08432f")]}
      <path d={`M-10 ${y(0)}V${y(34)}H410V${y(0)}Z`} fill="#08432f" />
      <path d={`M150 ${y(0)}V${y(20)}h100V${y(0)}Z`} fill="#8a94a8" /><path d={`M160 ${y(20)}h80v-6h-80Z`} fill="#c9d0de" />
    </svg>
  );
}
