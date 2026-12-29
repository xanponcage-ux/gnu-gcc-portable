import ExcelJS from "exceljs";
import { saveAs } from "file-saver";
import { planColumns, planTableTotals, planTotals } from "./agricoPlanTotals";

const maxFileBytes = 5 * 1024 * 1024;
const maxMaterialRows = 5000;
const maxSheetRows = 20000;
const dispatchColumns = ["Route", "Truck Size (MT)", "Day/Night", "Dispatch Date"];
const monthNames = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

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

function readDispatchDate(value) {
  if (value instanceof Date && Number.isFinite(value.getTime())) {
    value = value.toISOString().slice(0, 10);
  }
  const raw = String(value).trim();
  const parts = raw.match(/^(\d{1,2})[-/](\d{1,2}|[a-z]{3})[-/](\d{4})$/i);
  const month = parts && (/^\d+$/.test(parts[2]) ? Number(parts[2]) : monthNames.indexOf(parts[2].toLowerCase()) + 1);
  const iso = parts ? `${parts[3]}-${String(month).padStart(2, "0")}-${parts[1].padStart(2, "0")}` : raw;
  const date = new Date(iso + "T00:00:00Z");
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(iso) ||
      !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== iso) {
    throw new Error("Enter a valid Dispatch Date in DD-MM-YYYY format.");
  }
  return iso;
}

function readDispatch([routeValue, truck, dayNightValue, date]) {
  const route = typeof routeValue === "string" ? routeValue.trim() : "";
  if (!route || new TextEncoder().encode(route).length > 60) {
    throw new Error("Route is required and must fit within 60 bytes.");
  }
  const truckSize = numberCell(String(truck).trim().replace(/\s*MT$/i, ""), "Truck Size");
  if (truckSize > 9999.99 || Math.round(truckSize * 100) / 100 !== truckSize) {
    throw new Error("Truck Size must fit within 9999.99 MT with up to two decimal places.");
  }
  const dayNight = String(dayNightValue).trim().toUpperCase();
  if (dayNight !== "D" && dayNight !== "N") throw new Error("Day/Night must be D or N.");
  const dispatchDate = readDispatchDate(date);
  const heading = `${route} ${dispatchDate.split("-").reverse().join("-")} (${truckSize} MT) (${dayNight === "D" ? "Day" : "Night"})`;
  return { heading, route, truckSize, dayNight, dispatchDate, rows: [] };
}

function readOldHeading(value) {
  const heading = String(value).trim();
  const match = heading.match(/^(.+?)\s+(?:CA\s+)?(\d{1,2}[-/](?:\d{1,2}|[a-z]{3})[-/]\d{4}|\d{4}-\d{2}-\d{2})\s*\(\s*(\d+(?:\.\d+)?)\s*MT\s*\)\s*\(\s*(D|N|Day|Night)\s*\)$/i);
  if (!match) throw new Error("Use the four dispatch fields from the sample workbook.");
  return readDispatch([match[1], match[3], match[4][0], match[2]]);
}

function readMaterial(cells) {
  const [material, detail, weight, size, qty, bundles, kg] = cells;
  const materialNo = typeof material === "object" ? "" : String(material).trim();
  const description = typeof detail === "string" ? detail.trim() : "";
  const encoder = new TextEncoder();
  if (!materialNo || encoder.encode(materialNo).length > 18) {
    throw new Error("Material No. is required and must fit within 18 bytes.");
  }
  if (!description || encoder.encode(description).length > 40) {
    throw new Error("Material Description is required and must fit within 40 bytes.");
  }

  const weightPerPiece = numberCell(weight, "Weight per piece");
  const bundleSize = numberCell(size, "Bundle Size");
  const quantity = numberCell(qty, "Quantity");
  const totals = planTotals(weightPerPiece, bundleSize, quantity);
  if (weightPerPiece > 9999999999.999 ||
      Math.round(weightPerPiece * 1000) / 1000 !== weightPerPiece ||
      bundleSize > 9999999999 || quantity > 9999999999) {
    throw new Error("Check that weight, bundle size and quantity fit the schedule limits.");
  }
  if (hasValue(bundles) && numberCell(bundles, "Total Bundle") !== totals.totalBundles) {
    throw new Error("Total Bundle does not match Quantity divided by Bundle Size.");
  }
  const totalWeight = hasValue(kg) ? numberCell(kg, "Total Weight in KG") : totals.totalWeight;
  if (totalWeight > 9999999999 || !Number.isInteger(totalWeight)) {
    throw new Error("Total Weight in KG must be a positive whole number up to 9999999999.");
  }
  return { materialNo, description, weightPerPiece, bundleSize, quantity, totalBundles: totals.totalBundles, totalWeight };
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
  const sheets = workbook.worksheets.filter(sheet => sheet.name.toLowerCase() !== "example");
  const blocks = [];
  let rowCount = 0;
  for (const sheet of sheets) {
    try {
      const schedule = readDispatchSheet(sheet, rowCount);
      blocks.push(...schedule.blocks);
      rowCount = schedule.rowCount;
    } catch (error) {
      throw new Error(`Worksheet "${sheet.name}". ${error.message}`);
    }
  }
  if (!rowCount) throw new Error("Enter at least one material row on the Schedule worksheet.");
  return { blocks, rowCount };
}

function readDispatchSheet(sheet, firstSeq) {
  if (sheet.rowCount > maxSheetRows) throw new Error("This worksheet is too large.");
  const blocks = [];
  let block = null;
  let hasHeader = false;
  let hasTotals = false;
  let rowCount = firstSeq;
  let headingRow = 0;
  let awaitingDispatch = false;
  const header = planColumns.map(normalizedHeader);
  const dispatchHeader = dispatchColumns.map(normalizedHeader);

  function finishBlock() {
    if (awaitingDispatch) throw new Error(`Excel row ${headingRow}. Enter the four dispatch fields below the headings.`);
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
        if (hasValue(value)) throw new Error(`Excel row ${rowNumber}. Use columns A to G for the schedule.`);
        return;
      }
      cells[colNumber - 1] = value;
    });
    const values = planColumns.map((_, index) => cells[index] ?? "");
    if (!values.some(hasValue)) return;

    try {
      const [first, ...rest] = values;
      if (awaitingDispatch) {
        if (values.slice(4).some(hasValue)) throw new Error("Use columns A to D for the dispatch fields.");
        block = readDispatch(values);
        awaitingDispatch = false;
        return;
      }
      if (values.slice(0, 4).every((value, index) => normalizedHeader(value) === dispatchHeader[index]) &&
          values.slice(4).every(value => !hasValue(value))) {
        finishBlock();
        block = null;
        headingRow = rowNumber;
        awaitingDispatch = true;
        hasHeader = false;
        hasTotals = false;
        return;
      }
      if (hasValue(first) && rest.every(value => !hasValue(value))) {
        finishBlock();
        block = readOldHeading(first);
        headingRow = rowNumber;
        hasHeader = false;
        hasTotals = false;
        return;
      }

      if (!block) throw new Error("Start the block with the four dispatch fields from the sample.");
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
      block.rows.push({ ...readMaterial(values), seq: rowCount, rmMaterialNos: [] });
    } catch (error) {
      if (error.message.startsWith("Excel row ")) throw error;
      throw new Error(`Excel row ${rowNumber}. ${error.message}`);
    }
  });
  finishBlock();
  return { blocks, rowCount };
}

function writeBlock(sheet, heading, rows, dispatch) {
  const title = sheet.addRow(dispatch ? dispatchColumns : [heading]);
  if (dispatch) {
    const details = sheet.addRow(dispatch);
    details.getCell(3).dataValidation = {
      type: "list", allowBlank: false, formulae: ['"D,N"'], showErrorMessage: true,
      errorTitle: "Day/Night", error: "Enter D or N.",
    };
  } else {
    sheet.mergeCells(title.number, 1, title.number, planColumns.length);
  }
  title.eachCell(cell => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFFF00" } };
    cell.font = { bold: true };
    cell.alignment = { horizontal: "center" };
  });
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
  const dispatch = ["Origin to Destination", 19, "N", date];

  for (const sheet of [schedule, example]) {
    sheet.columns = [30, 51, 14, 18, 12, 15, 23].map(width => ({ width }));
    sheet.getColumn(1).numFmt = "@";
  }
  writeBlock(schedule, "", Array.from({ length: 8 }, () => []), dispatch);
  writeBlock(example, "", [
    ["DEMO001", "CROW BAR SAMPLE", 5.1, 6, 36, 6, 184],
    ["DEMO002", "SHOVEL SAMPLE", 2.55, 6, 60, 10, 153],
    ["Total", "", "", "", 96, 16, 337],
  ], dispatch);
  example.addRow([]);
  writeBlock(example, "", [
    ["DEMO003", "SECOND DISPATCH SAMPLE", 6.7, 5, 450, 90, 3015],
  ], ["Second Origin to Destination", 24, "D", date]);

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
