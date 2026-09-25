import ExcelJS from "exceljs";

/**
 * Reusable Excel Export Utility using ExcelJS.
 *
 * @param {Object} options
 * @param {Array<Object>} options.data - Array of row objects to export
 * @param {Array<Object>} options.columns - Array of column definitions: [{ header: "Name", key: "name", width: 20 }]
 * @param {string} [options.fileName="export.xlsx"] - Output file name
 * @param {string} [options.sheetName="Sheet1"] - Worksheet title
 * @param {string} [options.title=""] - Optional top title banner in worksheet
 */
export async function exportToExcel({
    data = [],
    columns = [],
    fileName = "export.xlsx",
    sheetName = "Sheet1",
    title = "",
}) {
    if (!data || data.length === 0) {
        throw new Error("No data available to export.");
    }

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "Swara Enterprises ERP";
    workbook.created = new Date();

    const worksheet = workbook.addWorksheet(sheetName, {
        views: [{ showGridLines: true }],
    });

    let startRow = 1;

    // Optional Title Header
    if (title) {
        worksheet.mergeCells(1, 1, 1, columns.length);
        const titleCell = worksheet.getCell(1, 1);
        titleCell.value = title;
        titleCell.font = { name: "Arial", size: 14, bold: true, color: { argb: "FFFFFFFF" } };
        titleCell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FF0B3D91" }, // Ocean Breeze Deep Navy
        };
        titleCell.alignment = { vertical: "middle", horizontal: "center" };
        worksheet.getRow(1).height = 30;
        startRow = 3; // Leave a space
    }

    // Set Column Definitions
    worksheet.columns = columns.map((col) => ({
        header: col.header,
        key: col.key,
        width: col.width || 18,
    }));

    // Style Header Row
    const headerRow = worksheet.getRow(startRow === 1 ? 1 : startRow - 1);
    if (startRow > 1) {
        // If title was added, re-set headers at startRow - 1
        const headerValues = columns.map((c) => c.header);
        headerRow.values = headerValues;
    }

    headerRow.height = 24;
    headerRow.eachCell((cell) => {
        cell.font = { name: "Arial", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
        cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FF0B3D91" }, // Ocean Breeze Deep Navy
        };
        cell.alignment = { vertical: "middle", horizontal: "center" };
        cell.border = {
            top: { style: "thin", color: { argb: "FF1E40AF" } },
            left: { style: "thin", color: { argb: "FF1E40AF" } },
            bottom: { style: "medium", color: { argb: "FF3BA7F2" } }, // Ocean Breeze Sky Blue accent line
            right: { style: "thin", color: { argb: "FF1E40AF" } },
        };
    });

    // Populate Data Rows
    data.forEach((item, index) => {
        const rowData = columns.map((col) => {
            if (typeof col.formatter === "function") {
                return col.formatter(item[col.key], item, index);
            }
            const val = item[col.key];
            if (val === null || val === undefined) return "";
            if (typeof val === "boolean") return val ? "Active" : "Inactive";
            return val;
        });

        const row = worksheet.addRow(rowData);
        row.height = 20;

        // Alternating zebra row backgrounds (Ocean Breeze Ice Blue)
        const isEven = index % 2 === 0;
        row.eachCell((cell) => {
            cell.font = { name: "Arial", size: 10 };
            cell.alignment = { vertical: "middle", horizontal: "left" };
            cell.border = {
                top: { style: "thin", color: { argb: "FFD0E7F7" } },
                left: { style: "thin", color: { argb: "FFD0E7F7" } },
                bottom: { style: "thin", color: { argb: "FFD0E7F7" } },
                right: { style: "thin", color: { argb: "FFD0E7F7" } },
            };
            if (!isEven) {
                cell.fill = {
                    type: "pattern",
                    pattern: "solid",
                    fgColor: { argb: "FFE8F6FF" }, // Ocean Breeze Soft Ice Blue
                };
            }
        });
    });

    // Auto-fit column widths if not explicitly provided
    worksheet.columns.forEach((column) => {
        let maxLen = column.header ? column.header.length : 12;
        data.forEach((item) => {
            const val = item[column.key];
            const strLen = val ? String(val).length : 0;
            if (strLen > maxLen) maxLen = strLen;
        });
        column.width = Math.min(Math.max(maxLen + 4, 14), 45);
    });

    // Generate Excel blob and trigger browser download
    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });

    const url = window.URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = fileName.endsWith(".xlsx") ? fileName : `${fileName}.xlsx`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    window.URL.revokeObjectURL(url);
}
