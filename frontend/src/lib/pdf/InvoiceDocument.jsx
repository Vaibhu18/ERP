import { StyleSheet, Text, View } from "@react-pdf/renderer";
import {
    InfoGrid,
    Letterhead,
    Note,
    PdfDocument,
    PdfPage,
    Section,
    Signatures,
    Table,
    Totals,
} from "./kit";
import { PDF_COLORS } from "./theme";

const s = StyleSheet.create({
    row: { flexDirection: "row", marginHorizontal: -5 },
    party: {
        borderWidth: 0.75,
        borderColor: PDF_COLORS.line,
        borderRadius: 6,
        paddingVertical: 8,
        paddingHorizontal: 10,
        flexGrow: 1,
    },
    partyName: { fontSize: 11, fontWeight: 700, color: PDF_COLORS.ink, marginBottom: 2 },
    partyLine: { fontSize: 8.5, color: PDF_COLORS.text, marginTop: 1 },
    summary: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginTop: 12 },
    words: { flex: 1, paddingRight: 18 },
    closing: { fontSize: 11, fontWeight: 700, color: PDF_COLORS.accent, marginTop: 10 },
});

/**
 * Generic invoice / bill PDF. All content comes in through `invoice` so Sale, Purchase
 * (and future documents like quotations or credit notes) share one layout:
 *
 * { title, number, date, meta: [{label, value}], status: {label, tone},
 *   party: {label, name, lines: []}, settlement: {title, items: [{label, value, tone}]},
 *   columns, rows, totals: {rows, grand}, amountInWords, note: {title, text},
 *   terms: {title, text}, closing, signatures: {left, right} }
 */
const InvoiceDocument = ({ invoice }) => (
    <PdfDocument title={`${invoice.title} ${invoice.number}`} subject={invoice.title}>
        <PdfPage>
            <Letterhead
                title={invoice.title}
                meta={[
                    { label: "No.", value: invoice.number },
                    { label: "Date", value: invoice.date },
                    ...(invoice.meta || []),
                ]}
                status={invoice.status}
            />

            <View style={[s.row, { marginBottom: 12 }]} wrap={false}>
                <Section title={invoice.party.label} style={{ flex: 1, marginHorizontal: 5, marginBottom: 0 }}>
                    <View style={s.party}>
                        <Text style={s.partyName}>{invoice.party.name}</Text>
                        {invoice.party.lines.filter(Boolean).map((line) => (
                            <Text key={line} style={s.partyLine}>
                                {line}
                            </Text>
                        ))}
                    </View>
                </Section>
                {invoice.settlement && (
                    <Section title={invoice.settlement.title} style={{ flex: 1, marginHorizontal: 5, marginBottom: 0 }}>
                        <InfoGrid columns={2} items={invoice.settlement.items} />
                    </Section>
                )}
            </View>

            <Table columns={invoice.columns} rows={invoice.rows} />

            <View style={s.summary} wrap={false}>
                <View style={s.words}>
                    <Note title="Amount in Words">{invoice.amountInWords}</Note>
                    {invoice.note?.text ? (
                        <Note title={invoice.note.title} style={{ marginTop: 8 }}>
                            {invoice.note.text}
                        </Note>
                    ) : null}
                    {invoice.closing ? <Text style={s.closing}>{invoice.closing}</Text> : null}
                </View>
                <Totals rows={invoice.totals.rows} grand={invoice.totals.grand} />
            </View>

            {invoice.terms?.text ? (
                <Note title={invoice.terms.title} style={{ marginTop: 16 }}>
                    {invoice.terms.text}
                </Note>
            ) : null}

            <Signatures left={invoice.signatures?.left} right={invoice.signatures?.right} />
        </PdfPage>
    </PdfDocument>
);

export default InvoiceDocument;
