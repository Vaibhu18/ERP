import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { BRAND } from "@/config/brand";

export const formatMonthLabel = (monthStr) => {
    if (!monthStr) return "";
    const parts = String(monthStr).split("-");
    if (parts.length < 2) return monthStr;
    const year = parts[0];
    const monthIndex = parseInt(parts[1], 10) - 1;
    const monthNames = [
        "January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December"
    ];
    const monthName = monthNames[monthIndex] || parts[1];
    return `${monthName} ${year}`;
};

export const generateSalarySlipPdf = (record) => {
    if (!record) return;

    // Normalise fields whether from Pending item or Paid Payment item
    const emp = record.empId && typeof record.empId === "object" ? record.empId : record;
    const empName = emp.name || record.name || "Employee";
    const empContact = emp.contact || record.contact || "-";
    const empGender = emp.gender || record.gender || "-";
    const paymentMonth = record.paymentMonth || "-";
    const paymentMonthFormatted = formatMonthLabel(paymentMonth);
    const paymentDate = record.date
        ? new Date(record.date).toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric",
        })
        : new Date().toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric",
        });
    const paymentMode = record.paymentMode || "-";
    const disbursedBy = record.createdBy?.name || "Admin";

    const totalPayableDays = Number(record.totalPayableDays ?? (Number(record.fullDays || 0) + Number(record.halfDays || 0) * 0.5));
    const perDay = Number(record.perDay || emp.perDay || 0);
    const grossSalary = Number(record.grossSalary ?? (totalPayableDays * perDay));
    const advanceDeducted = Number(record.advancedAmount || 0);
    const netPayable = Number(record.netPayableAmount ?? Math.max(0, grossSalary - advanceDeducted));

    const doc = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
    });

    const pageWidth = doc.internal.pageSize.getWidth();

    // 1. Top Header Banner
    doc.setFillColor(15, 23, 42); // slate-900
    doc.rect(0, 0, pageWidth, 31, "F");

    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.text(BRAND.name.toUpperCase(), pageWidth / 2, 11, { align: "center" });

    doc.setFont("helvetica", "normal");
    doc.setTextColor(203, 213, 225); // slate-300
    if (BRAND.address) {
        doc.setFontSize(8);
        doc.text(BRAND.address, pageWidth / 2, 16, { align: "center" });
    }
    doc.setFontSize(9);
    doc.text("OFFICIAL EMPLOYEE SALARY SLIP", pageWidth / 2, 22, { align: "center" });
    doc.text(`Salary Month: ${paymentMonthFormatted}`, pageWidth / 2, 27, { align: "center" });

    // 2. Employee & Payment Information Box
    autoTable(doc, {
        startY: 36,
        theme: "plain",
        styles: {
            fontSize: 9,
            cellPadding: 2,
            textColor: [15, 23, 42],
        },
        columnStyles: {
            0: { fontStyle: "bold", width: 40, textColor: [71, 85, 105] },
            1: { width: 55 },
            2: { fontStyle: "bold", width: 40, textColor: [71, 85, 105] },
            3: { width: 55 },
        },
        body: [
            ["Employee Name:", empName, "Payslip Date:", paymentDate],
            ["Contact Number:", empContact, "Payment Mode:", paymentMode],
            ["Gender / Profile:", empGender, "Disbursed By:", disbursedBy],
        ],
    });

    // 3. Attendance & Earnings Table
    autoTable(doc, {
        startY: doc.lastAutoTable.finalY + 4,
        head: [["Attendance & Calculation Particulars", "Value / Count"]],
        headStyles: {
            fillColor: [30, 41, 59],
            textColor: 255,
            fontStyle: "bold",
            fontSize: 9.5,
        },
        styles: {
            fontSize: 9,
            cellPadding: 3,
        },
        columnStyles: {
            0: { width: 120 },
            1: { width: 70, halign: "right", fontStyle: "bold" },
        },
        body: [
            ["Total Payable Working Days", `${totalPayableDays} Days`],
            ["Daily Wage Rate (Per Day)", `Rs. ${perDay.toLocaleString("en-IN", { minimumFractionDigits: 2 })}`],
            ["Gross Calculated Salary", `Rs. ${grossSalary.toLocaleString("en-IN", { minimumFractionDigits: 2 })}`],
            ["Advance Amount Deducted", `- Rs. ${advanceDeducted.toLocaleString("en-IN", { minimumFractionDigits: 2 })}`],
        ],
    });

    // 4. Net Salary Highlight Row
    autoTable(doc, {
        startY: doc.lastAutoTable.finalY,
        theme: "plain",
        styles: {
            fontSize: 11,
            cellPadding: 4,
            fontStyle: "bold",
        },
        columnStyles: {
            0: { width: 120, fillColor: [241, 245, 249], textColor: [15, 23, 42] },
            1: { width: 70, halign: "right", fillColor: [220, 252, 231], textColor: [22, 101, 52] }, // green highlight
        },
        body: [
            ["NET PAYABLE / DISBURSED AMOUNT", `Rs. ${netPayable.toLocaleString("en-IN", { minimumFractionDigits: 2 })}`],
        ],
    });

    // 5. Signatures and Verification
    const finalY = doc.lastAutoTable.finalY + 30;

    doc.setDrawColor(148, 163, 184); // slate-400
    doc.line(20, finalY, 75, finalY);
    doc.line(pageWidth - 75, finalY, pageWidth - 20, finalY);

    doc.setFontSize(8.5);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(71, 85, 105);
    doc.text("Employee Signature", 47, finalY + 5, { align: "center" });
    doc.text(`Authorized Signatory (${BRAND.name})`, pageWidth - 47, finalY + 5, { align: "center" });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
        `This is an ERP-generated official payroll slip from ${BRAND.name} ERP · Powered by ${BRAND.poweredBy}`,
        pageWidth / 2,
        doc.internal.pageSize.getHeight() - 10,
        { align: "center" }
    );

    const safeName = empName.replace(/[^a-zA-Z0-9]/g, "_");
    doc.save(`Salary_Slip_${safeName}_${paymentMonth}.pdf`);
};
