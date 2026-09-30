import "@fontsource/noto-sans/400.css";
import "@fontsource/noto-sans/600.css";
import "@fontsource/noto-sans/700.css";
import { BRAND } from "@/config/brand";
import { PDF_COLORS as C, TONES, toneColor } from "@/lib/pdf/theme";
import logo from "@/assets/logo.jpg";

/**
 * On-screen twin of lib/pdf/InvoiceDocument.jsx: same `invoice` object, same blocks, same font,
 * colours and proportions (PDF points × 4/3 = CSS px), so what you see is what downloads.
 * Keep the two files in step when changing the layout.
 */

const SHEET_WIDTH = 794; // A4 width at 96 dpi (595pt)
const SHEET_MIN_HEIGHT = 1123; // A4 height (842pt)
const pt = (n) => (n * 4) / 3;

const FONT = "'Noto Sans', system-ui, sans-serif";

const sectionTitle = {
    fontSize: pt(8),
    fontWeight: 700,
    color: C.accent,
    letterSpacing: pt(0.8),
    textTransform: "uppercase",
    marginBottom: pt(5),
};
const boxed = { border: `${pt(0.75)}px solid ${C.line}`, borderRadius: pt(6) };

const Badge = ({ label, tone = "neutral" }) => {
    const t = TONES[tone] || TONES.neutral;
    return (
        <span
            style={{
                display: "inline-block",
                marginTop: pt(6),
                padding: `${pt(2.5)}px ${pt(8)}px`,
                borderRadius: pt(10),
                border: `${pt(0.75)}px solid ${t.border}`,
                background: t.background,
                color: t.color,
                fontSize: pt(7.5),
                fontWeight: 700,
                letterSpacing: pt(0.6),
            }}
        >
            {label}
        </span>
    );
};

const Letterhead = ({ title, meta, status }) => {
    const contact = [BRAND.phone, BRAND.email].filter(Boolean).join("  ·  ");
    const brandLine = { fontSize: pt(8), color: C.muted, marginTop: pt(1.5), lineHeight: 1.35 };
    return (
        <header>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                <div style={{ display: "flex", alignItems: "flex-start", flex: 1, paddingRight: pt(16) }}>
                    <img
                        src={logo}
                        alt=""
                        style={{ width: pt(44), height: pt(44), objectFit: "contain", marginRight: pt(10), borderRadius: pt(6) }}
                    />
                    <div style={{ flex: 1 }}>
                        <div style={{ fontSize: pt(16), fontWeight: 700, color: C.accent, lineHeight: 1.2 }}>{BRAND.name}</div>
                        {BRAND.companyName !== BRAND.name && (
                            <div style={{ fontSize: pt(9.5), fontWeight: 600, color: C.ink, marginTop: pt(1) }}>{BRAND.companyName}</div>
                        )}
                        {BRAND.address && <div style={brandLine}>{BRAND.address}</div>}
                        {contact && <div style={brandLine}>{contact}</div>}
                        {BRAND.gstin && <div style={brandLine}>GSTIN: {BRAND.gstin}</div>}
                    </div>
                </div>
                <div style={{ width: pt(200), display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
                    <div
                        style={{
                            fontSize: pt(15),
                            fontWeight: 700,
                            color: C.ink,
                            letterSpacing: pt(0.8),
                            textAlign: "right",
                            marginBottom: pt(4),
                            lineHeight: 1.2,
                        }}
                    >
                        {title}
                    </div>
                    {meta
                        .filter((m) => m.value)
                        .map((m) => (
                            <div key={m.label} style={{ display: "flex", justifyContent: "flex-end", marginTop: pt(2) }}>
                                <span style={{ fontSize: pt(8), color: C.muted, marginRight: pt(6) }}>{m.label}</span>
                                <span style={{ fontSize: pt(8.5), fontWeight: 600, color: C.ink, textAlign: "right" }}>{m.value}</span>
                            </div>
                        ))}
                    {status && <Badge label={status.label} tone={status.tone} />}
                </div>
            </div>
            <div style={{ height: pt(2), background: C.accent, borderRadius: pt(1), margin: `${pt(12)}px 0 ${pt(14)}px` }} />
        </header>
    );
};

const InfoGrid = ({ items, columns }) => (
    <div
        style={{
            ...boxed,
            display: "flex",
            flexWrap: "wrap",
            background: C.surface,
            padding: `${pt(6)}px ${pt(4)}px`,
        }}
    >
        {items
            .filter((item) => item.value !== undefined && item.value !== null && item.value !== "")
            .map((item) => (
                <div key={item.label} style={{ width: `${100 / columns}%`, padding: `${pt(4)}px ${pt(6)}px` }}>
                    <div style={{ fontSize: pt(7.5), color: C.muted, marginBottom: pt(1) }}>{item.label}</div>
                    <div style={{ fontSize: pt(9), fontWeight: 600, color: toneColor(item.tone) || C.ink }}>{item.value}</div>
                </div>
            ))}
    </div>
);

const Cell = ({ cell, column, forceStrong }) => {
    const c = cell && typeof cell === "object" ? cell : { text: cell };
    return (
        <td
            style={{
                width: column.width,
                textAlign: column.align || "left",
                padding: `${pt(5.5)}px ${pt(7)}px`,
                fontSize: pt(8.5),
                verticalAlign: "top",
                color: toneColor(c.tone) || (c.strong || forceStrong ? C.ink : C.text),
                fontWeight: c.strong || forceStrong ? 700 : 400,
            }}
        >
            {c.text ?? ""}
            {c.sub ? <div style={{ fontSize: pt(7.5), color: C.muted, marginTop: pt(1), fontWeight: 400 }}>{c.sub}</div> : null}
        </td>
    );
};

const ItemsTable = ({ columns, rows }) => (
    <div style={{ ...boxed, overflow: "hidden" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed" }}>
            <thead>
                <tr style={{ background: C.accent, printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" }}>
                    {columns.map((col, i) => (
                        <th
                            key={col.label || i}
                            style={{
                                width: col.width,
                                textAlign: col.align || "left",
                                padding: `${pt(6)}px ${pt(7)}px`,
                                fontSize: pt(8),
                                fontWeight: 700,
                                color: C.white,
                            }}
                        >
                            {col.label}
                        </th>
                    ))}
                </tr>
            </thead>
            <tbody>
                {rows.map((cells, r) => (
                    <tr
                        key={r}
                        style={{
                            borderTop: `${pt(0.75)}px solid ${C.line}`,
                            background: r % 2 === 1 ? C.surface : C.white,
                            breakInside: "avoid",
                        }}
                    >
                        {columns.map((col, i) => (
                            <Cell key={col.label || i} cell={cells[i]} column={col} />
                        ))}
                    </tr>
                ))}
            </tbody>
        </table>
    </div>
);

const Totals = ({ rows, grand }) => (
    <div style={{ width: pt(230), flexShrink: 0 }}>
        {rows.map((row) => (
            <div key={row.label} style={{ display: "flex", justifyContent: "space-between", padding: `${pt(3)}px ${pt(2)}px` }}>
                <span style={{ fontSize: pt(8.5), color: C.muted }}>{row.label}</span>
                <span style={{ fontSize: pt(9), fontWeight: 600, color: toneColor(row.tone) || C.ink }}>{row.value}</span>
            </div>
        ))}
        {grand && (
            <div
                style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    background: C.accent,
                    borderRadius: pt(6),
                    padding: `${pt(8)}px ${pt(10)}px`,
                    marginTop: pt(4),
                    printColorAdjust: "exact",
                    WebkitPrintColorAdjust: "exact",
                }}
            >
                <span style={{ fontSize: pt(8.5), fontWeight: 700, color: C.white, letterSpacing: pt(0.6), textTransform: "uppercase" }}>
                    {grand.label}
                </span>
                <span style={{ fontSize: pt(13), fontWeight: 700, color: C.white }}>{grand.value}</span>
            </div>
        )}
    </div>
);

const Note = ({ title, children, style }) => (
    <div style={style}>
        {title && <div style={{ fontSize: pt(8), fontWeight: 700, color: C.ink, marginBottom: pt(2) }}>{title}</div>}
        <div style={{ fontSize: pt(8), color: C.muted, lineHeight: 1.45 }}>{children}</div>
    </div>
);

const Signature = ({ label, sub }) => (
    <div style={{ width: pt(180), textAlign: "center" }}>
        <div style={{ borderTop: `${pt(0.75)}px solid ${C.faint}`, marginBottom: pt(4) }} />
        <div style={{ fontSize: pt(8.5), fontWeight: 600, color: C.ink }}>{label}</div>
        {sub && <div style={{ fontSize: pt(7.5), color: C.muted }}>{sub}</div>}
    </div>
);

/** A4 invoice sheet (fixed 794px wide; wrap it in <ScaledSheet> to fit small screens). */
const InvoicePreview = ({ invoice, id }) => (
    <article
        id={id}
        style={{
            position: "relative",
            width: SHEET_WIDTH,
            minHeight: SHEET_MIN_HEIGHT,
            padding: `${pt(30)}px ${pt(36)}px ${pt(58)}px`,
            background: C.white,
            color: C.text,
            fontFamily: FONT,
            fontSize: pt(9),
            lineHeight: 1.4,
            colorScheme: "light",
            boxSizing: "border-box",
        }}
    >
        <Letterhead
            title={invoice.title}
            meta={[{ label: "No.", value: invoice.number }, { label: "Date", value: invoice.date }, ...(invoice.meta || [])]}
            status={invoice.status}
        />

        <div style={{ display: "flex", gap: pt(10), marginBottom: pt(12) }}>
            <section style={{ flex: 1, display: "flex", flexDirection: "column" }}>
                <div style={sectionTitle}>{invoice.party.label}</div>
                <div style={{ ...boxed, flexGrow: 1, padding: `${pt(8)}px ${pt(10)}px` }}>
                    <div style={{ fontSize: pt(11), fontWeight: 700, color: C.ink, marginBottom: pt(2) }}>{invoice.party.name}</div>
                    {invoice.party.lines.filter(Boolean).map((line) => (
                        <div key={line} style={{ fontSize: pt(8.5), marginTop: pt(1) }}>
                            {line}
                        </div>
                    ))}
                </div>
            </section>
            {invoice.settlement && (
                <section style={{ flex: 1 }}>
                    <div style={sectionTitle}>{invoice.settlement.title}</div>
                    <InfoGrid columns={2} items={invoice.settlement.items} />
                </section>
            )}
        </div>

        <ItemsTable columns={invoice.columns} rows={invoice.rows} />

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginTop: pt(12), breakInside: "avoid" }}>
            <div style={{ flex: 1, paddingRight: pt(18) }}>
                <Note title="Amount in Words">{invoice.amountInWords}</Note>
                {invoice.note?.text && (
                    <Note title={invoice.note.title} style={{ marginTop: pt(8) }}>
                        {invoice.note.text}
                    </Note>
                )}
                {invoice.closing && (
                    <div style={{ fontSize: pt(11), fontWeight: 700, color: C.accent, marginTop: pt(10) }}>{invoice.closing}</div>
                )}
            </div>
            <Totals rows={invoice.totals.rows} grand={invoice.totals.grand} />
        </div>

        {invoice.terms?.text && (
            <Note title={invoice.terms.title} style={{ marginTop: pt(16), breakInside: "avoid" }}>
                {invoice.terms.text}
            </Note>
        )}

        <div style={{ display: "flex", justifyContent: "space-between", marginTop: pt(34), breakInside: "avoid" }}>
            {invoice.signatures?.left ? <Signature {...invoice.signatures.left} /> : <span />}
            {invoice.signatures?.right ? <Signature {...invoice.signatures.right} /> : <span />}
        </div>

        <footer
            style={{
                position: "absolute",
                left: pt(36),
                right: pt(36),
                bottom: pt(22),
                display: "flex",
                justifyContent: "space-between",
                borderTop: `${pt(0.75)}px solid ${C.line}`,
                paddingTop: pt(6),
                fontSize: pt(7),
                color: C.faint,
            }}
        >
            <span>
                Computer-generated document from {BRAND.name} ERP. No signature is required unless stated.
                {BRAND.poweredBy ? ` Powered by ${BRAND.poweredBy}.` : ""}
            </span>
        </footer>
    </article>
);

export default InvoicePreview;
