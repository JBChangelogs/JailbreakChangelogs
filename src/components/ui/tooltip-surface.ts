type Side = "top" | "right" | "bottom" | "left";

export function tooltipSurfacePath(
  width: number,
  height: number,
  radius: number,
  side: Side,
  arrowCenter: number,
  showArrow: boolean,
) {
  const left = 7.5;
  const top = 7.5;
  const right = width + 6.5;
  const bottom = height + 6.5;
  const r = Math.max(
    0,
    Math.min(radius - 0.5, (width - 1) / 2, (height - 1) / 2),
  );
  const center = arrowCenter + 7;
  const arrow = (edge: Side, points: string) =>
    showArrow && side === edge ? points : "";

  return [
    `M ${left + r} ${top}`,
    arrow(
      "bottom",
      `L ${center - 6} ${top} L ${center} ${top - 6} L ${center + 6} ${top}`,
    ),
    `L ${right - r} ${top} A ${r} ${r} 0 0 1 ${right} ${top + r}`,
    arrow(
      "left",
      `L ${right} ${center - 6} L ${right + 6} ${center} L ${right} ${center + 6}`,
    ),
    `L ${right} ${bottom - r} A ${r} ${r} 0 0 1 ${right - r} ${bottom}`,
    arrow(
      "top",
      `L ${center + 6} ${bottom} L ${center} ${bottom + 6} L ${center - 6} ${bottom}`,
    ),
    `L ${left + r} ${bottom} A ${r} ${r} 0 0 1 ${left} ${bottom - r}`,
    arrow(
      "right",
      `L ${left} ${center + 6} L ${left - 6} ${center} L ${left} ${center - 6}`,
    ),
    `L ${left} ${top + r} A ${r} ${r} 0 0 1 ${left + r} ${top} Z`,
  ]
    .filter(Boolean)
    .join(" ");
}
