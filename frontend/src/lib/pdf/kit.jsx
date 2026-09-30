import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { BRAND } from "@/config/brand";
import logo from "@/assets/logo.jpg";
import { PDF_FONT } from "./fonts";
import { PDF_COLORS, TONES, toneColor } from "./theme";

/**
 * Building blocks shared by every ERP document (invoices, salary slips, statements).
 * A4 portrait, vector text, fonts ≥ 7.5pt so pages stay readable when a phone fits them to width.
 */

const C = PDF_COLORS;

const s = StyleSheet.create({
    page: {
        fontFamily: PDF_FONT,
        // No lineHeight here: on <Page> it makes react-pdf drop fixed absolute elements (the footer)
        fontSize: 9,
        color: C.text,
        paddingTop: 30,
        paddingBottom: 58,
        paddingHorizontal: 36,
        backgroundColor: C.white,
    },

    // Letterhead
    letterhead: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
    brand: { flexDirection: "row", alignItems: "flex-start", flex: 1, paddingRight: 16 },
    logo: { width: 44, height: 44, objectFit: "contain", marginRight: 10, borderRadius: 6 },
    brandText: { flex: 1 },
    brandName: { fontSize: 16, fontWeight: 700, color: C.accent, lineHeight: 1.2 },
    companyName: { fontSize: 9.5, fontWeight: 600, color: C.ink, marginTop: 1 },
    brandLine: { fontSize: 8, color: C.muted, marginTop: 1.5, lineHeight: 1.35 },
    docBlock: { width: 200, alignItems: "flex-end" },
    docTitle: { fontSize: 15, fontWeight: 700, color: C.ink, letterSpacing: 0.8, textAlign: "right", marginBottom: 4 },
    metaRow: { flexDirection: "row", justifyContent: "flex-end", marginTop: 2 },
    metaLabel: { fontSize: 8, color: C.muted, marginRight: 6 },
    metaValue: { fontSize: 8.5, fontWeight: 600, color: C.ink, textAlign: "right" },
    rule: { height: 2, backgroundColor: C.accent, marginTop: 12, marginBottom: 14, borderRadius: 1 },

    badge: { marginTop: 6, paddingVertical: 2.5, paddingHorizontal: 8, borderRadius: 10, borderWidth: 0.75 },
    badgeText: { fontSize: 7.5, fontWeight: 700, letterSpacing: 0.6 },

    // Sections
    section: { marginBottom: 12 },
    sectionTitle: {
        fontSize: 8,
        fontWeight: 700,
        color: C.accent,
        letterSpacing: 0.8,
        textTransform: "uppercase",
        marginBottom: 5,
    },

    // Key / value grid
    grid: {
        flexDirection: "row",
        flexWrap: "wrap",
        borderWidth: 0.75,
        borderColor: C.line,
        borderRadius: 6,
        backgroundColor: C.surface,
        paddingVertical: 6,
        paddingHorizontal: 4,
    },
    gridCell: { paddingVertical: 4, paddingHorizontal: 6 },
    gridLabel: { fontSize: 7.5, color: C.muted, marginBottom: 1 },
    gridValue: { fontSize: 9, fontWeight: 600, color: C.ink },

    // Compact label ↔ value rows
    list: { borderWidth: 0.75, borderColor: C.line, borderRadius: 6, backgroundColor: C.surface, paddingHorizontal: 10, paddingVertical: 3 },
    listRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 4 },
    listRowBorder: { borderTopWidth: 0.75, borderTopColor: C.line },
    listLabel: { fontSize: 8.5, color: C.muted, paddingRight: 10, flexShrink: 0 },
    listValue: { flex: 1, fontSize: 9, fontWeight: 600, color: C.ink, textAlign: "right", lineHeight: 1.35 },

    // Stat tiles
    stats: { flexDirection: "row", marginHorizontal: -3 },
    stat: {
        flex: 1,
        marginHorizontal: 3,
        borderWidth: 0.75,
        borderColor: C.line,
        borderRadius: 6,
        paddingVertical: 7,
        paddingHorizontal: 8,
    },
    statLabel: { fontSize: 7.5, color: C.muted, textTransform: "uppercase", letterSpacing: 0.4 },
    statValue: { fontSize: 12, fontWeight: 700, color: C.ink, marginTop: 2 },

    // Table
    table: { borderWidth: 0.75, borderColor: C.line, borderRadius: 6 },
    thead: {
        flexDirection: "row",
        backgroundColor: C.accent,
        borderTopLeftRadius: 5,
        borderTopRightRadius: 5,
    },
    th: { fontSize: 8, fontWeight: 700, color: C.white, paddingVertical: 6, paddingHorizontal: 7 },
    tr: { flexDirection: "row", borderTopWidth: 0.75, borderTopColor: C.line },
    trAlt: { backgroundColor: C.surface },
    trFoot: { backgroundColor: C.accentSoft },
    td: { paddingVertical: 5.5, paddingHorizontal: 7, fontSize: 8.5, color: C.text },
    tdStrong: { fontWeight: 700, color: C.ink },
    tdSub: { fontSize: 7.5, color: C.muted, marginTop: 1 },

    // Totals
    totals: { width: 230 },
    totalRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 3, paddingHorizontal: 2 },
    totalLabel: { fontSize: 8.5, color: C.muted },
    totalValue: { fontSize: 9, fontWeight: 600, color: C.ink },
    grand: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        backgroundColor: C.accent,
        borderRadius: 6,
        paddingVertical: 8,
        paddingHorizontal: 10,
        marginTop: 4,
    },
    grandLabel: { fontSize: 8.5, fontWeight: 700, color: C.white, letterSpacing: 0.6, textTransform: "uppercase" },
    grandValue: { fontSize: 13, fontWeight: 700, color: C.white },

    // Callout (net pay, notes)
    callout: { borderRadius: 6, borderWidth: 0.75, paddingVertical: 9, paddingHorizontal: 12 },
    calloutRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
    calloutLabel: { fontSize: 9, fontWeight: 700, letterSpacing: 0.6, textTransform: "uppercase" },
    calloutValue: { fontSize: 16, fontWeight: 700 },
    calloutNote: { fontSize: 8, marginTop: 3 },

    // Signatures
    signatures: { flexDirection: "row", justifyContent: "space-between", marginTop: 34 },
    signature: { width: 180, alignItems: "center" },
    signLine: { alignSelf: "stretch", borderTopWidth: 0.75, borderTopColor: C.faint, marginBottom: 4 },
    signLabel: { fontSize: 8.5, fontWeight: 600, color: C.ink, textAlign: "center" },
    signSub: { fontSize: 7.5, color: C.muted, textAlign: "center" },

    // Footer and watermark
    footer: {
        position: "absolute",
        left: 36,
        right: 36,
        bottom: 22,
        flexDirection: "row",
        justifyContent: "space-between",
        borderTopWidth: 0.75,
        borderTopColor: C.line,
        paddingTop: 6,
    },
    footerText: { fontSize: 7, color: C.faint, maxWidth: 420 },
    watermark: {
        position: "absolute",
        top: 330,
        left: 0,
        right: 0,
        textAlign: "center",
        fontSize: 96,
        fontWeight: 700,
        color: C.faint,
        opacity: 0.1,
        transform: "rotate(-28deg)",
    },

    note: { fontSize: 8, color: C.muted, lineHeight: 1.45 },
    noteTitle: { fontSize: 8, fontWeight: 700, color: C.ink, marginBottom: 2 },
});

/** <Document> with metadata filled from the brand. */
export const PdfDocument = ({ title, subject, children }) => (
    <Document
        title={title}
        subject={subject}
        author={BRAND.companyName}
        creator={`${BRAND.name} ERP`}
        producer={`${BRAND.name} ERP`}
        language="en-IN"
    >
        {children}
    </Document>
);

/** A4 page with the standard footer (and an optional diagonal watermark such as "DRAFT"). */
export const PdfPage = ({ watermark, children }) => (
    <Page size="A4" style={s.page} wrap>
        {children}
        <View style={s.footer} fixed>
            <Text style={s.footerText}>
                Computer-generated document from {BRAND.name} ERP. No signature is required unless stated.
                {BRAND.poweredBy ? ` Powered by ${BRAND.poweredBy}.` : ""}
            </Text>
            <Text style={s.footerText} render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
        {/* Drawn last so boxes with backgrounds don't hide it; it is translucent */}
        {watermark && (
            <Text style={s.watermark} fixed>
                {watermark}
            </Text>
        )}
    </Page>
);

export const Badge = ({ label, tone = "neutral" }) => {
    const t = TONES[tone] || TONES.neutral;
    return (
        <View style={[s.badge, { backgroundColor: t.background, borderColor: t.border }]}>
            <Text style={[s.badgeText, { color: t.color }]}>{label}</Text>
        </View>
    );
};

/**
 * Company letterhead on the left (logo, brand, registered name, address, contacts, GSTIN from .env),
 * document title, meta rows and status badge on the right.
 */
export const Letterhead = ({ title, meta = [], status }) => {
    const contact = [BRAND.phone, BRAND.email].filter(Boolean).join("  ·  ");
    return (
        <View>
            <View style={s.letterhead}>
                <View style={s.brand}>
                    <Image src={logo} style={s.logo} />
                    <View style={s.brandText}>
                        <Text style={s.brandName}>{BRAND.name}</Text>
                        {BRAND.companyName && BRAND.companyName !== BRAND.name && (
                            <Text style={s.companyName}>{BRAND.companyName}</Text>
                        )}
                        {BRAND.address ? <Text style={s.brandLine}>{BRAND.address}</Text> : null}
                        {contact ? <Text style={s.brandLine}>{contact}</Text> : null}
                        {BRAND.gstin ? <Text style={s.brandLine}>GSTIN: {BRAND.gstin}</Text> : null}
                    </View>
                </View>
                <View style={s.docBlock}>
                    <Text style={s.docTitle}>{title}</Text>
                    {meta
                        .filter((m) => m.value)
                        .map((m) => (
                            <View key={m.label} style={s.metaRow}>
                                <Text style={s.metaLabel}>{m.label}</Text>
                                <Text style={s.metaValue}>{m.value}</Text>
                            </View>
                        ))}
                    {status && <Badge label={status.label} tone={status.tone} />}
                </View>
            </View>
            <View style={s.rule} />
        </View>
    );
};

export const Section = ({ title, children, style, wrap = false }) => (
    <View style={[s.section, style]} wrap={wrap}>
        {title && <Text style={s.sectionTitle}>{title}</Text>}
        {children}
    </View>
);

/** Label / value pairs laid out in `columns` columns; items without a value are skipped. */
export const InfoGrid = ({ items, columns = 3 }) => (
    <View style={s.grid}>
        {items
            .filter((item) => item.value !== undefined && item.value !== null && item.value !== "")
            .map((item) => (
                <View key={item.label} style={[s.gridCell, { width: `${100 / columns}%` }]}>
                    <Text style={s.gridLabel}>{item.label}</Text>
                    <Text style={[s.gridValue, item.tone && { color: toneColor(item.tone) }]}>{item.value}</Text>
                </View>
            ))}
    </View>
);

/** Label on the left, value on the right, one per row; items without a value are skipped. */
export const KeyValueList = ({ items }) => (
    <View style={s.list}>
        {items
            .filter((item) => item.value !== undefined && item.value !== null && item.value !== "")
            .map((item, i) => (
                <View key={item.label} style={[s.listRow, i > 0 && s.listRowBorder]}>
                    <Text style={s.listLabel}>{item.label}</Text>
                    <Text style={[s.listValue, item.tone && { color: toneColor(item.tone) }]}>{item.value}</Text>
                </View>
            ))}
    </View>
);

export const StatTiles = ({ items }) => (
    <View style={s.stats}>
        {items.map((item) => (
            <View key={item.label} style={s.stat}>
                <Text style={s.statLabel}>{item.label}</Text>
                <Text style={[s.statValue, item.tone && { color: toneColor(item.tone) }]}>{item.value}</Text>
            </View>
        ))}
    </View>
);

/**
 * columns: [{ label, width: "40%", align: "left" | "right" | "center" }]
 * rows:    arrays of cells; a cell is a string or { text, sub, strong, tone }
 * footer:  optional totals row (same cell format)
 */
export const Table = ({ columns, rows, footer }) => {
    const cellStyle = (col) => ({ width: col.width, textAlign: col.align || "left" });
    const renderCells = (cells, forceStrong) =>
        columns.map((col, i) => {
            const cell = cells[i];
            const c = cell && typeof cell === "object" ? cell : { text: cell };
            return (
                <View key={col.label || i} style={[s.td, cellStyle(col)]}>
                    <Text
                        style={[
                            (c.strong || forceStrong) && s.tdStrong,
                            c.tone && { color: toneColor(c.tone) },
                        ]}
                    >
                        {c.text ?? ""}
                    </Text>
                    {c.sub ? <Text style={s.tdSub}>{c.sub}</Text> : null}
                </View>
            );
        });

    return (
        <View style={s.table}>
            <View style={s.thead} fixed>
                {columns.map((col, i) => (
                    <Text key={col.label || i} style={[s.th, cellStyle(col)]}>
                        {col.label}
                    </Text>
                ))}
            </View>
            {rows.map((cells, r) => (
                <View key={r} style={[s.tr, r % 2 === 1 && s.trAlt]} wrap={false}>
                    {renderCells(cells)}
                </View>
            ))}
            {footer && (
                <View style={[s.tr, s.trFoot]} wrap={false}>
                    {renderCells(footer, true)}
                </View>
            )}
        </View>
    );
};

/** Right-aligned summary lines ending in the accent "grand total" bar. */
export const Totals = ({ rows = [], grand, style }) => (
    <View style={[s.totals, style]} wrap={false}>
        {rows.map((row) => (
            <View key={row.label} style={s.totalRow}>
                <Text style={s.totalLabel}>{row.label}</Text>
                <Text style={[s.totalValue, row.tone && { color: toneColor(row.tone) }]}>{row.value}</Text>
            </View>
        ))}
        {grand && (
            <View style={s.grand}>
                <Text style={s.grandLabel}>{grand.label}</Text>
                <Text style={s.grandValue}>{grand.value}</Text>
            </View>
        )}
    </View>
);

/** Highlighted amount box, e.g. NET PAY with the amount in words underneath. */
export const Callout = ({ label, value, note, tone = "success" }) => {
    const t = TONES[tone] || TONES.success;
    return (
        <View style={[s.callout, { backgroundColor: t.background, borderColor: t.border }]} wrap={false}>
            <View style={s.calloutRow}>
                <Text style={[s.calloutLabel, { color: t.color }]}>{label}</Text>
                <Text style={[s.calloutValue, { color: t.color }]}>{value}</Text>
            </View>
            {note ? <Text style={[s.calloutNote, { color: t.color }]}>{note}</Text> : null}
        </View>
    );
};

export const Note = ({ title, children, style }) => (
    <View style={style} wrap={false}>
        {title && <Text style={s.noteTitle}>{title}</Text>}
        <Text style={s.note}>{children}</Text>
    </View>
);

/** Two signature lines: [{ label, sub }] rendered left and right. */
export const Signatures = ({ left, right }) => (
    <View style={s.signatures} wrap={false}>
        {[left, right].map((sig, i) =>
            sig ? (
                <View key={i} style={s.signature}>
                    <View style={s.signLine} />
                    <Text style={s.signLabel}>{sig.label}</Text>
                    {sig.sub ? <Text style={s.signSub}>{sig.sub}</Text> : null}
                </View>
            ) : (
                <View key={i} />
            ),
        )}
    </View>
);
