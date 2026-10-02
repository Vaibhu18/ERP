import { formatINR } from "@/utils/format";

// Shared Recharts styling: recessive dashed hairline grid, muted ticks, no axis line on the value axis
export const AXIS_TICK = { fill: "var(--muted-foreground)", fontSize: 11 };
export const GRID_PROPS = { stroke: "var(--border)", strokeDasharray: "3 4", vertical: false };

export const formatMoneyTooltip = (value) => formatINR(value, Number.isInteger(Number(value)) ? 0 : 2);
