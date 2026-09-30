/** Colours and tones shared by the PDF kit and document templates. */

export const PDF_COLORS = {
    accent: "#534685",
    accentSoft: "#efedf6",
    ink: "#0f172a",
    text: "#334155",
    muted: "#64748b",
    faint: "#94a3b8",
    line: "#e2e8f0",
    surface: "#f8fafc",
    success: "#15803d",
    successSoft: "#dcfce7",
    warning: "#b45309",
    warningSoft: "#fef3c7",
    danger: "#b91c1c",
    dangerSoft: "#fee2e2",
    white: "#ffffff",
};

const C = PDF_COLORS;

export const TONES = {
    neutral: { color: C.text, background: C.surface, border: C.line },
    accent: { color: C.accent, background: C.accentSoft, border: C.accentSoft },
    success: { color: C.success, background: C.successSoft, border: C.successSoft },
    warning: { color: C.warning, background: C.warningSoft, border: C.warningSoft },
    danger: { color: C.danger, background: C.dangerSoft, border: C.dangerSoft },
};

/** Text colour for a tone name, for use in table cells and totals. */
export const toneColor = (tone) => (tone ? TONES[tone]?.color : undefined);
