import ExcelJS from "exceljs";
import { saveAs } from "file-saver";
import { planColumns, planTableTotals, planTotals } from "./agricoPlanTotals";

const maxFileBytes = 5 * 1024 * 1024;
const maxMaterialRows = 5000;
const maxSheetRows = 20000;

function cellValue(cell) {
  const value = cell.value;
  if (value == null) return "";
  if (typeof value !== "object") return value;
  if ("formula" in value || "sharedFormula" in value) return value.result ?? "";
  if ("richText" in value) return cell.text;
  if ("hyperlink" in value) return value.text || "";
  return value;
}

const hasValue = value => value != null && String(value).trim() !== "";
const normalizedHeader = value => String(value).toUpperCase().replace(/[^A-Z0-9]+/g, "");

function numberCell(value, label) {
  const raw = String(value).trim();
  if (typeof value !== "number" && !/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(raw)) {
    throw new Error(`${label} must be a positive number.`);
  }
  const number = Number(raw.replace(/,/g, ""));
  if (!Number.isFinite(number) || number <= 0) throw new Error(`${label} must be a positive number.`);
  return number;
}

function readHeading(value) {
  const heading = String(value).trim();
  const match = heading.match(/^(.+?)\s*\(\s*(\d+(?:\.\d+)?)\s*MT\s*\)(?:\s*\([^()]+\))*$/i);
  if (!match || Number(match[2]) <= 0 || !Number.isFinite(Number(match[2]))) {
    throw new Error("Use a dispatch heading with truck size, for example Origin to Destination 16-12-2026 (19 MT) (Night).");
  }
  const route = match[1].replace(/\s+(?:CA\s+)?\d{1,2}[-/](?:\d{1,2}|[a-z]{3})[-/]\d{4}\s*$/i, "").trim();
  if (!route) throw new Error("Include the dispatch route before the truck size.");
  return { heading, route, rows: [] };
}

function readMaterial(cells) {
  const [material, detail, weight, size, qty, bundles, kg] = cells;
  const materialNo = typeof material === "object" ? "" : String(material).trim();
  const description = typeof detail === "string" ? detail.trim() : "";
  if (!materialNo || !description) throw new Error("Material No. and Material Description are required.");

  const weightPerPiece = numberCell(weight, "Weight per piece");
  const bundleSize = numberCell(size, "Bundle Size");
  const quantity = numberCell(qty, "Quantity");
  const totals = planTotals(weightPerPiece, bundleSize, quantity);
  if (hasValue(bundles) && numberCell(bundles, "Total Bundle") !== totals.totalBundles) {
    throw new Error("Total Bundle does not match Quantity divided by Bundle Size.");
  }
  if (hasValue(kg) && Math.round(numberCell(kg, "Total Weight")) !== totals.totalWeight) {
    throw new Error("Total Weight does not match Quantity times Weight per Piece.");
  }
  return { materialNo, description, weightPerPiece, bundleSize, quantity, ...totals };
}

export async function readScheduleFile(file) {
  if (!/\.xlsx$/i.test(file.name) || file.size > maxFileBytes) {
    throw new Error("Choose an .xlsx workbook of up to 5 MB.");
  }

  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(await file.arrayBuffer());
  } catch {
    throw new Error("Unable to read this workbook. Use the downloaded .xlsx sample.");
  }
  const sheet = workbook.getWorksheet("Schedule") || workbook.worksheets[0];
  if (!sheet || sheet.rowCount > maxSheetRows) throw new Error("The Schedule worksheet is missing or too large.");

  const blocks = [];
  let block = null;
  let hasHeader = false;
  let hasTotals = false;
  let rowCount = 0;
  let headingRow = 0;
  const header = planColumns.map(normalizedHeader);

  function finishBlock() {
    if (!block) return;
    if (!hasHeader || !block.rows.length) {
      throw new Error(`Excel row ${headingRow}. Each dispatch block needs column headings and material rows.`);
    }
    blocks.push(block);
  }

  sheet.eachRow((row, rowNumber) => {
    const cells = [];
    row.eachCell((cell, colNumber) => {
      if (cell.type === ExcelJS.ValueType.Merge) return;
      const value = cellValue(cell);
      if (colNumber > planColumns.length) {
        if (hasValue(value)) throw new Error(`Excel row ${rowNumber}. Use columns A to G on the Schedule worksheet.`);
        return;
      }
      cells[colNumber - 1] = value;
    });
    const values = planColumns.map((_, index) => cells[index] ?? "");
    if (!values.some(hasValue)) return;

    try {
      const [first, ...rest] = values;
      if (hasValue(first) && rest.every(value => !hasValue(value))) {
        finishBlock();
        block = readHeading(first);
        headingRow = rowNumber;
        hasHeader = false;
        hasTotals = false;
        return;
      }

      if (!block) throw new Error("Start the block with its dispatch heading in column A.");
      if (!hasHeader) {
        if (!values.every((value, index) => normalizedHeader(value) === header[index])) {
          throw new Error("Use the seven column headings from the sample file.");
        }
        hasHeader = true;
        return;
      }

      const totalsLabel = /^(?:grand\s+)?totals?$/i.test(String(first).trim()) &&
        values.slice(1, 4).every(value => !hasValue(value));
      const unlabeledTotals = values.slice(0, 4).every(value => !hasValue(value)) &&
        values.slice(4).every(hasValue);
      if (totalsLabel || unlabeledTotals) {
        if (!block.rows.length || hasTotals) throw new Error("Place one totals row after the material rows.");
        hasTotals = true;
        return;
      }
      if (hasTotals) throw new Error("Start a new dispatch block after the totals row.");
      rowCount += 1;
      if (rowCount > maxMaterialRows) throw new Error(`Use at most ${maxMaterialRows} material rows.`);
      block.rows.push(readMaterial(values));
    } catch (error) {
      if (error.message.startsWith("Excel row ")) throw error;
      throw new Error(`Excel row ${rowNumber}. ${error.message}`);
    }
  });
  finishBlock();
  if (!rowCount) throw new Error("Enter at least one material row on the Schedule worksheet.");
  return { blocks, rowCount };
}

function writeBlock(sheet, heading, rows) {
  const title = sheet.addRow([heading]);
  sheet.mergeCells(title.number, 1, title.number, planColumns.length);
  title.getCell(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFFF00" } };
  title.getCell(1).font = { bold: true };
  title.getCell(1).alignment = { horizontal: "center" };
  const headers = sheet.addRow(planColumns);
  headers.eachCell(cell => {
    cell.font = { bold: true, color: { argb: "FF963634" } };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  });
  headers.height = 30;

  for (const values of rows) {
    const row = sheet.addRow(values);
    row.getCell(1).numFmt = "@";
    row.getCell(3).numFmt = "0.000";
    row.getCell(7).numFmt = "0";
  }
  for (let row = title.number; row <= sheet.rowCount; row += 1) {
    for (let col = 1; col <= planColumns.length; col += 1) {
      const edge = { style: "thin", color: { argb: "FF222222" } };
      sheet.getCell(row, col).border = { top: edge, left: edge, bottom: edge, right: edge };
    }
  }
}

export async function downloadScheduleSample(scheduleDate) {
  const workbook = new ExcelJS.Workbook();
  const schedule = workbook.addWorksheet("Schedule");
  const example = workbook.addWorksheet("Example");
  const date = scheduleDate ? scheduleDate.split("-").reverse().join("-") : "DD-MM-YYYY";
  const heading = `Origin to Destination ${date} (19 MT) (Night)`;

  for (const sheet of [schedule, example]) {
    sheet.columns = [15, 51, 12, 12, 12, 15, 19].map(width => ({ width }));
    sheet.getColumn(1).numFmt = "@";
  }
  writeBlock(schedule, heading, Array.from({ length: 8 }, () => []));
  writeBlock(example, heading, [
    ["DEMO001", "CROW BAR SAMPLE", 5.1, 6, 36, 6, 184],
    ["DEMO002", "SHOVEL SAMPLE", 2.55, 6, 60, 10, 153],
    ["Total", "", "", "", 96, 16, 337],
  ]);
  example.addRow([]);
  writeBlock(example, `Second Origin to Destination ${date} (24 MT)`, [
    ["DEMO003", "SECOND DISPATCH SAMPLE", 6.7, 5, 450, 90, 3015],
  ]);

  await saveWorkbook(workbook, "Agrico_Dispatch_Schedule_Sample.xlsx");
}

export async function downloadPlanTable(heading, rows, fileName) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Dispatch Plan");
  sheet.columns = [15, 51, 12, 12, 12, 15, 19].map(width => ({ width }));
  const values = rows.map(row => [
    String(row.materialNo), row.description, Number(row.weightPerPiece),
    row.bundleSize === "" ? "" : Number(row.bundleSize),
    row.quantity === "" ? "" : Number(row.quantity), row.totalBundles, row.totalWeight,
  ]);
  const totals = planTableTotals(rows);
  writeBlock(sheet, heading, values.concat([[
    "Total", "", "", "", totals?.pieces ?? "—", totals?.bundles ?? "—", totals?.weight ?? "—",
  ]]));
  await saveWorkbook(workbook, fileName);
}

async function saveWorkbook(workbook, fileName) {
  const bytes = await workbook.xlsx.writeBuffer();
  saveAs(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), fileName);
}
