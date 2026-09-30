import ExcelJS from "exceljs";
import { BRAND } from "@/config/brand";

/**
 * Branded Excel export (ExcelJS).
 *
 * Layout: company name, report title, a line describing the active filters, then a table with a
 * crimson header, frozen header row, typed cells and an optional totals row.
 *
 * @param {Object} options
 * @param {Array<Object>} options.data - Rows to export (already filtered by the caller)
 * @param {Array<Object>} options.columns - Column definitions:
 *   { header, key, width?, type?, total?, tone?, formatter? }
 *   - type: "text" (default) | "index" (row #) | "integer" | "number" | "currency" | "date" | "datetime"
 *   - total: true to sum the column in the totals row (numeric types only)
 *   - tone: (value, row) => "success" | "danger" | "warning" | "info" | "neutral" | undefined
 *   - formatter: (value, row, index) => value to write instead of row[key]
 * @param {string} options.fileName - Output file name (".xlsx" added when missing)
 * @param {string} [options.sheetName="Report"] - Worksheet tab name
 * @param {string} [options.title=""] - Report title under the company name
 * @param {Array<{label: string, value: string}>} [options.filters=[]] - Active filters, printed under the title
 */


// Same palette as the app (index.css)
const COLORS = {
    brand: "FFC2185B",
    brandDark: "FFA3144D",
    headerFill: "FFF9E8EF", // brand crimson at 10% over white (Excel has no fill opacity)
    headerBorder: "FFEFC6D6",
    gridLine: "FFD6D3D1",
    text: "FF1C1917",
    muted: "FF6B645E",
    zebra: "FFFAF9F7",
    totalFill: "FFF5F5F4",
};

const TONES = {
    success: { font: "FF047857", fill: "FFECFDF5" },
    danger: { font: "FFB91C1C", fill: "FFFEF2F2" },
    warning: { font: "FFB45309", fill: "FFFFFBEB" },
    info: { font: "FF1D4ED8", fill: "FFEFF6FF" },
    neutral: { font: "FF57534E", fill: "FFF5F5F4" },
};

const NUMBER_FORMATS = {
    index: "0",
    integer: "#,##0",
    number: "#,##0.00",
    currency: '"₹"#,##0.00',
    date: "dd-mmm-yyyy",
    datetime: "dd-mmm-yyyy hh:mm AM/PM",
};

const NUMERIC_TYPES = new Set(["index", "integer", "number", "currency"]);
const FONT = "Calibri";

const solid = (argb) => ({ type: "pattern", pattern: "solid", fgColor: { argb } });

/** Thin cell lines on all four sides. */
const allSides = (argb) => {
    const line = { style: "thin", color: { argb } };
    return { top: line, left: line, bottom: line, right: line };
};

const toDate = (value) => {
    if (value === null || value === undefined || value === "") return null;
    const date = value instanceof Date ? value : new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
};

const toNumber = (value) => {
    if (value === null || value === undefined || value === "") return null;
    const num = typeof value === "number" ? value : Number(String(value).replace(/[₹,\s]/g, ""));
    return Number.isFinite(num) ? num : null;
};

/** Cell value typed for its column: real numbers and dates so Excel can sort, filter and sum. */
const typedValue = (column, raw) => {
    const type = column.type || "text";
    if (NUMERIC_TYPES.has(type)) return toNumber(raw);
    if (type === "date" || type === "datetime") {
        const date = toDate(raw);
        // ExcelJS writes dates in UTC; shift so the local calendar day is kept
        return date ? new Date(date.getTime() - date.getTimezoneOffset() * 60000) : null;
    }
    if (raw === null || raw === undefined || raw === "") return null;
    if (typeof raw === "boolean") return raw ? "Yes" : "No";
    return String(raw);
};

/** Width in characters, from the header and the displayed values. */
const autoWidth = (column, values) => {
    if (column.width) return column.width;
    const type = column.type || "text";
    const lengths = values.map((v) => {
        if (v === null || v === undefined) return 1;
        if (type === "date") return 12;
        if (type === "datetime") return 20;
        if (NUMERIC_TYPES.has(type)) return Math.round(Math.abs(v)).toLocaleString("en-IN").length + (type === "integer" || type === "index" ? 1 : 4);
        return String(v).length;
    });
    const longest = Math.max(String(column.header).length, ...lengths);
    return Math.min(Math.max(longest + 3, 8), 48);
};

const alignmentFor = (type) => {
    if (type === "index") return "center";
    if (NUMERIC_TYPES.has(type)) return "right";
    if (type === "date" || type === "datetime") return "center";
    return "left";
};

/** "01 Sep 2026 – 29 Sep 2026" for filter summaries and titles. */
export const describeDateRange = (startDate, endDate) => {
    const fmt = (d) => {
        const date = toDate(d);
        return date
            ? date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
            : "—";
    };
    return `${fmt(startDate)} – ${fmt(endDate)}`;
};

export async function exportToExcel({
    data = [],
    columns = [],
    fileName = "export.xlsx",
    sheetName = "Report",
    title = "",
    filters = [],
}) {
    if (!data || data.length === 0) {
        throw new Error("No data available to export.");
    }

    const workbook = new ExcelJS.Workbook();
    workbook.creator = `${BRAND.name} ERP · Powered by ${BRAND.poweredBy}`;
    workbook.created = new Date();
    workbook.title = title || sheetName;

    const colCount = columns.length;
    // Name, [address], report title, info line, spacer, then the table header
    const HEADER_ROW = BRAND.address ? 6 : 5;

    const worksheet = workbook.addWorksheet(sheetName.slice(0, 31), {
        views: [{ state: "frozen", ySplit: HEADER_ROW, showGridLines: true }],
        pageSetup: {
            paperSize: 9, // A4
            orientation: colCount > 6 ? "landscape" : "portrait",
            fitToPage: true,
            fitToWidth: 1,
            fitToHeight: 0,
            margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.3, footer: 0.3 },
        },
        headerFooter: { oddFooter: `&L${BRAND.name}&CPowered by ${BRAND.poweredBy}&RPage &P of &N` },
    });

    // ── Title block ──────────────────────────────────────────────
    const generatedAt = new Date().toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
    const filterText = filters
        .filter((f) => f && f.value !== undefined && f.value !== null && f.value !== "")
        .map((f) => `${f.label}: ${f.value}`);
    const meta = [...filterText, `${data.length} record${data.length === 1 ? "" : "s"}`, `Generated ${generatedAt}`, `Powered by ${BRAND.poweredBy}`].join("   ·   ");

    const titleLines = [
        { text: BRAND.name.toUpperCase(), font: { name: FONT, size: 16, bold: true, color: { argb: COLORS.brand } }, height: 26 },
        BRAND.address && { text: BRAND.address, font: { name: FONT, size: 9, color: { argb: COLORS.muted } }, height: 15 },
        { text: title || sheetName, font: { name: FONT, size: 12, bold: true, color: { argb: COLORS.text } }, height: 20 },
        { text: meta, font: { name: FONT, size: 9, color: { argb: COLORS.muted } }, height: 16 },
    ].filter(Boolean);
    titleLines.forEach((line, i) => {
        const rowNumber = i + 1;
        worksheet.mergeCells(rowNumber, 1, rowNumber, colCount);
        const cell = worksheet.getCell(rowNumber, 1);
        cell.value = line.text;
        cell.font = line.font;
        cell.alignment = { vertical: "middle", horizontal: "left" };
        worksheet.getRow(rowNumber).height = line.height;
    });
    worksheet.getRow(HEADER_ROW - 1).height = 8;

    // ── Header ───────────────────────────────────────────────────
    const headerRow = worksheet.getRow(HEADER_ROW);
    headerRow.height = 24;
    columns.forEach((column, i) => {
        const cell = headerRow.getCell(i + 1);
        cell.value = column.header;
        cell.font = { name: FONT, size: 10, bold: true, color: { argb: COLORS.brandDark } };
        cell.fill = solid(COLORS.headerFill);
        cell.alignment = {
            vertical: "middle",
            horizontal: alignmentFor(column.type),
            wrapText: true,
        };
        cell.border = allSides(COLORS.headerBorder);
    });

    // ── Data rows ────────────────────────────────────────────────
    const typedRows = data.map((item, index) =>
        columns.map((column) => {
            const raw = typeof column.formatter === "function"
                ? column.formatter(item[column.key], item, index)
                : item[column.key];
            return { raw, value: typedValue(column, raw), tone: column.tone?.(raw, item) };
        }),
    );

    // Widths first, so long text can wrap inside its column and the row can grow to fit it
    const widths = columns.map((column, i) => autoWidth(column, typedRows.map((cells) => cells[i].value)));
    widths.forEach((width, i) => {
        worksheet.getColumn(i + 1).width = width;
    });
    const wrapsIn = (value, width) => typeof value === "string" && value.length > width - 2;
    const LINE_HEIGHT = 13;

    typedRows.forEach((cells, index) => {
        const row = worksheet.getRow(HEADER_ROW + 1 + index);
        const lines = Math.max(
            1,
            ...cells.map(({ value }, i) =>
                wrapsIn(value, widths[i]) ? Math.ceil(value.length / (widths[i] - 2)) : 1,
            ),
        );
        row.height = Math.max(18, lines * LINE_HEIGHT + 5);
        const zebra = index % 2 === 1;
        cells.forEach(({ value, tone }, i) => {
            const column = columns[i];
            const type = column.type || "text";
            const cell = row.getCell(i + 1);

            cell.value = value ?? (NUMERIC_TYPES.has(type) ? null : "—");
            if (NUMBER_FORMATS[type] && value !== null) cell.numFmt = NUMBER_FORMATS[type];

            const palette = tone ? TONES[tone] : null;
            cell.font = {
                name: FONT,
                size: 10,
                bold: Boolean(palette),
                color: { argb: palette ? palette.font : value === null ? COLORS.muted : COLORS.text },
            };
            if (palette) cell.fill = solid(palette.fill);
            else if (zebra) cell.fill = solid(COLORS.zebra);

            cell.alignment = {
                vertical: "middle",
                horizontal: palette ? "center" : alignmentFor(type),
                wrapText: type === "text" && wrapsIn(value, widths[i]),
            };
            cell.border = allSides(COLORS.gridLine);
        });
    });

    // ── Totals row ───────────────────────────────────────────────
    const firstDataRow = HEADER_ROW + 1;
    const lastDataRow = HEADER_ROW + data.length;
    if (columns.some((c) => c.total)) {
        const totalRow = worksheet.getRow(lastDataRow + 1);
        totalRow.height = 22;
        columns.forEach((column, i) => {
            const cell = totalRow.getCell(i + 1);
            cell.fill = solid(COLORS.totalFill);
            cell.font = { name: FONT, size: 10, bold: true, color: { argb: COLORS.text } };
            cell.border = {
                ...allSides(COLORS.gridLine),
                top: { style: "medium", color: { argb: COLORS.brand } },
            };
            cell.alignment = { vertical: "middle", horizontal: alignmentFor(column.type) };

            if (i === 0) {
                cell.value = "Total";
                cell.alignment = { vertical: "middle", horizontal: "left" };
            } else if (column.total && NUMERIC_TYPES.has(column.type) && column.type !== "index") {
                const letter = worksheet.getColumn(i + 1).letter;
                const sum = typedRows.reduce((acc, cells) => acc + (cells[i].value || 0), 0);
                cell.value = { formula: `SUM(${letter}${firstDataRow}:${letter}${lastDataRow})`, result: sum };
                cell.numFmt = NUMBER_FORMATS[column.type];
            }
        });
    }

    // ── Print titles ─────────────────────────────────────────────
    worksheet.pageSetup.printTitlesRow = `${HEADER_ROW}:${HEADER_ROW}`;

    // ── Download ─────────────────────────────────────────────────
    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });

    const safeName = fileName.replace(/[\\/:*?"<>|]+/g, "-");
    const url = window.URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = safeName.endsWith(".xlsx") ? safeName : `${safeName}.xlsx`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    window.URL.revokeObjectURL(url);
}
