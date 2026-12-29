const colors = ["#22d8ff", "#2f9bff", "#5a74ff", "#8a5cff", "#c264ff"];
const point = (i: number, r: number) => {
  const angle = (-90 + i * 72) * (Math.PI / 180);
  return [50 + r * Math.cos(angle), 52 + r * Math.sin(angle)].map((n) => n.toFixed(2));
};

/** Five stages, five sides (penta means five). Each completed stage closes one side, in the logo's cyan to violet. */
export function Penta({ done = 5, active = false, size = 28, label }: { done?: number; active?: boolean; size?: number; label?: string }) {
  return (
    <svg className="penta" viewBox="0 0 100 100" width={size} height={size} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {[0, 1, 2, 3, 4].map((i) => {
        const [x1, y1] = point(i, 42);
        const [x2, y2] = point(i + 1, 42);
        const state = i < done ? "on" : i === done && active ? "next" : "off";
        return <line key={i} data-state={state} style={state === "on" ? { stroke: colors[i] } : undefined} x1={x1} y1={y1} x2={x2} y2={y2} />;
      })}
    </svg>
  );
}
