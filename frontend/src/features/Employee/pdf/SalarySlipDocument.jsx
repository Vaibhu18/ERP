import { View } from "@react-pdf/renderer";
import { BRAND } from "@/config/brand";
import { formatINR } from "@/utils/format";
import {
    Callout,
    InfoGrid,
    KeyValueList,
    Letterhead,
    Note,
    PdfDocument,
    PdfPage,
    Section,
    Signatures,
    StatTiles,
    Table,
} from "@/lib/pdf/kit";

const days = (n) => (n === null || n === undefined ? "—" : `${n}`);

/** Salary slip PDF. `slip` comes from buildSalarySlip(). */
const SalarySlipDocument = ({ slip }) => {
    const { employee, attendance, earnings, deductions, advance, payment, isPaid } = slip;
    const hasBreakdown = attendance.fullDays !== null || attendance.halfDays !== null;

    return (
        <PdfDocument title={`Salary Slip - ${employee.name} - ${slip.monthLabel}`} subject="Salary Slip">
            <PdfPage watermark={isPaid ? null : "DRAFT"}>
                <Letterhead
                    title="SALARY SLIP"
                    meta={[
                        { label: "Slip No.", value: slip.slipNo },
                        { label: "Salary Month", value: slip.monthLabel },
                        { label: "Pay Period", value: slip.periodLabel },
                    ]}
                    status={isPaid ? { label: "PAID", tone: "success" } : { label: "DRAFT · NOT PAID", tone: "warning" }}
                />

                <Section title="Employee Details">
                    <InfoGrid
                        columns={3}
                        items={[
                            { label: "Employee Name", value: employee.name },
                            { label: "Employee ID", value: employee.code },
                            { label: "Contact Number", value: employee.contact },
                            { label: "Gender", value: employee.gender },
                            { label: "PAN", value: employee.pan },
                            { label: "Aadhaar", value: employee.aadhaar },
                            { label: "Qualification", value: employee.qualification },
                        ]}
                    />
                </Section>

                <Section title="Attendance Summary">
                    <StatTiles
                        items={[
                            { label: "Days in Month", value: days(attendance.daysInMonth) },
                            ...(hasBreakdown
                                ? [
                                      { label: "Full Days", value: days(attendance.fullDays) },
                                      { label: "Half Days", value: days(attendance.halfDays) },
                                  ]
                                : []),
                            { label: "Payable Days", value: days(attendance.payableDays), tone: "accent" },
                            { label: "Rate / Day", value: formatINR(earnings.perDay) },
                        ]}
                    />
                </Section>

                <Section title="Earnings & Deductions">
                    <Table
                        columns={[
                            { label: "Particulars", width: "34%" },
                            { label: "Calculation", width: "30%" },
                            { label: "Earnings", width: "18%", align: "right" },
                            { label: "Deductions", width: "18%", align: "right" },
                        ]}
                        rows={[
                            [
                                { text: "Wages", strong: true, sub: "Daily-rated salary" },
                                `${attendance.payableDays} days × ${formatINR(earnings.perDay)}`,
                                formatINR(earnings.gross),
                                "—",
                            ],
                            [
                                { text: "Salary Advance Recovery", strong: true, sub: "Adjusted against advance paid earlier" },
                                advance.before !== null ? `From balance of ${formatINR(advance.before)}` : "—",
                                "—",
                                { text: formatINR(deductions.advance), tone: deductions.advance > 0 ? "danger" : undefined },
                            ],
                        ]}
                        footer={["Total", "", formatINR(earnings.gross), formatINR(deductions.total)]}
                    />
                </Section>

                <Section>
                    <Callout
                        label={isPaid ? "Net Pay (Disbursed)" : "Net Payable"}
                        value={formatINR(slip.net)}
                        note={`${slip.netInWords}  ·  Gross ${formatINR(earnings.gross)} − Deductions ${formatINR(deductions.total)}`}
                        tone={isPaid ? "success" : "warning"}
                    />
                </Section>

                <View style={{ flexDirection: "row", marginHorizontal: -5 }} wrap={false}>
                    <Section title="Salary Advance Account" style={{ flex: 1, marginHorizontal: 5 }}>
                        <KeyValueList
                            items={[
                                { label: "Opening Advance Balance", value: advance.before !== null ? formatINR(advance.before) : "Not recorded" },
                                { label: "Recovered This Month", value: formatINR(advance.deducted), tone: advance.deducted > 0 ? "danger" : undefined },
                                { label: "Closing Advance Balance", value: advance.after !== null ? formatINR(advance.after) : "Not recorded", tone: "accent" },
                            ]}
                        />
                    </Section>

                    <Section title="Payment Details" style={{ flex: 1, marginHorizontal: 5 }}>
                        <KeyValueList
                            items={
                                isPaid
                                    ? [
                                          { label: "Payment Date", value: payment.date },
                                          { label: "Payment Mode", value: payment.mode },
                                          {
                                              label: "Paid From",
                                              value: slip.net > 0 ? `${BRAND.companyName} account (debited)` : "No cash paid (fully adjusted)",
                                          },
                                          { label: "Ledger Reference", value: payment.reference },
                                          { label: "Disbursed By", value: payment.disbursedBy },
                                      ]
                                    : [
                                          { label: "Status", value: "Salary not yet disbursed", tone: "warning" },
                                          { label: "Note", value: "Figures are provisional until payment is confirmed." },
                                      ]
                            }
                        />
                    </Section>
                </View>

                {advance.before === null && isPaid && (
                    <Note style={{ marginTop: 2 }}>
                        Advance balances were not captured for payments recorded before this slip format; only the amount recovered is shown.
                    </Note>
                )}

                <Signatures
                    left={{ label: "Employee Signature", sub: employee.name }}
                    right={{ label: "Authorized Signatory", sub: `For ${BRAND.companyName}` }}
                />
            </PdfPage>
        </PdfDocument>
    );
};

export default SalarySlipDocument;
