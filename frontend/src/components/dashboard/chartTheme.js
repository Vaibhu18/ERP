import { formatINR } from "@/utils/format";

// Shared Recharts styling: recessive solid hairline grid and muted ticks, no axis lines
export const AXIS_TICK = { fill: "var(--muted-foreground)", fontSize: 12 };
export const GRID_PROPS = { stroke: "var(--border)", vertical: false };

export const formatMoneyTooltip = (value) => formatINR(value, Number.isInteger(Number(value)) ? 0 : 2);
