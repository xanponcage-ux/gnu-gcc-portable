import { getValue } from "express-ctx";
import oracledb from "oracledb";

export const agricoPlant = "4603";
export const planRowLimit = 5000;
export const planHeadingLimit = 255;

export class PlanError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

export interface PlanMaterial {
  materialNo: string;
  description: string;
  weightPerPiece: number;
  bundleSize: number;
  quantity: number;
  totalBundles: number;
  totalWeight: number;
}

export interface DispatchBlock {
  heading: string;
  route: string;
  truckSize: number;
  rows: PlanMaterial[];
}

export interface ScheduleUpload {
  scheduleDate: string;
  shift: string;
  blocks: DispatchBlock[];
}

export function wholeNumber(value: unknown, field: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0) {
    throw new PlanError(`${field} must be a positive whole number.`);
  }
  return value;
}

export function calculateTotals(weightPerPiece: number, bundleSize: number, quantity: number) {
  if (quantity % bundleSize !== 0) {
    throw new PlanError("Quantity must be a multiple of Bundle Size.");
  }
  const totalWeight = Math.round(weightPerPiece * quantity);
  if (!Number.isSafeInteger(totalWeight) || totalWeight <= 0) {
    throw new PlanError("Total weight must be a positive whole number of kilograms.");
  }
  return { totalBundles: quantity / bundleSize, totalWeight };
}

function textField(value: unknown, field: string, maxBytes: number): string {
  if (typeof value !== "string" || !value.trim() || Buffer.byteLength(value.trim(), "utf8") > maxBytes) {
    throw new PlanError(`${field} is required and must fit within ${maxBytes} bytes.`);
  }
  return value.trim();
}

function parseHeading(value: unknown) {
  const heading = textField(value, "Dispatch heading", planHeadingLimit);
  const match = heading.match(/^(.+?)\s*\(\s*(\d+(?:\.\d+)?)\s*MT\s*\)(?:\s*\([^()]+\))*$/i);
  const truckSize = Number(match?.[2]);
  if (!match || !Number.isFinite(truckSize) || truckSize <= 0) {
    throw new PlanError("Include the truck size in the dispatch heading, for example (19 MT).");
  }
  const route = match[1].replace(/\s+(?:CA\s+)?\d{1,2}[-/](?:\d{1,2}|[a-z]{3})[-/]\d{4}\s*$/i, "").trim();
  if (!route) throw new PlanError("Include the dispatch route before the truck size.");
  return { heading, route, truckSize };
}

export function parseScheduleUpload(body: any): ScheduleUpload {
  const { scheduleDate, shift, blocks } = body || {};
  if (typeof scheduleDate !== "string" || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(scheduleDate)) {
    throw new PlanError("Enter a valid Schedule Date.");
  }
  const date = new Date(scheduleDate + "T00:00:00Z");
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== scheduleDate) {
    throw new PlanError("Enter a valid Schedule Date.");
  }
  if (!["A", "B", "C"].includes(shift)) throw new PlanError("Select a shift.");
  if (!Array.isArray(blocks) || !blocks.length || blocks.length > planRowLimit) {
    throw new PlanError("Upload a schedule with at least one dispatch block.");
  }

  let rowCount = 0;
  const validated = blocks.map((block, blockIndex) => {
    if (!Array.isArray(block?.rows) || !block.rows.length) {
      throw new PlanError(`Dispatch block ${blockIndex + 1} has no material rows.`);
    }
    rowCount += block.rows.length;
    if (rowCount > planRowLimit) throw new PlanError(`Upload up to ${planRowLimit} material rows at a time.`);
    const heading = parseHeading(block.heading);
    const rows = block.rows.map((row: any, index: number): PlanMaterial => {
      try {
        const materialNo = textField(row?.materialNo, "Material No.", 40);
        const description = textField(row?.description, "Material Description", 255);
        const weightPerPiece = row?.weightPerPiece;
        if (typeof weightPerPiece !== "number" || !Number.isFinite(weightPerPiece) || weightPerPiece <= 0) {
          throw new PlanError("Weight per piece must be positive.");
        }
        const bundleSize = wholeNumber(row.bundleSize, "Bundle Size");
        const quantity = wholeNumber(row.quantity, "Quantity");
        const totals = calculateTotals(weightPerPiece, bundleSize, quantity);
        return { materialNo, description, weightPerPiece, bundleSize, quantity, ...totals };
      } catch (error) {
        if (!(error instanceof PlanError)) throw error;
        throw new PlanError(`Dispatch block ${blockIndex + 1}, material row ${index + 1}. ${error.message}`);
      }
    });
    return { ...heading, rows };
  });

  return { scheduleDate, shift, blocks: validated };
}

export async function withPlanTransaction<T>(work: (connection: oracledb.Connection) => Promise<T>): Promise<T> {
  const connection = await oracledb.getPool(getValue("user")).getConnection();
  try {
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback().catch(rollbackError => console.error("Agrico plan rollback", rollbackError));
    throw error;
  } finally {
    await connection.close().catch(closeError => console.error("Agrico plan connection close", closeError));
  }
}
