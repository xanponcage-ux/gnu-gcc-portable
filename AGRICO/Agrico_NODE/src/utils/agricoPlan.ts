export const agricoPlant = "4603";
export const planRowLimit = 5000;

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
  dayNight: "D" | "N";
  dispatchDate: string;
  rows: Array<PlanMaterial & { rmMaterialNos: string[] }>;
}

export interface RawMaterialStock {
  materialNo: string;
  description: string | null;
  availableKg: number;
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

function dateField(value: unknown, field: string): string {
  if (typeof value !== "string" || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) {
    throw new PlanError(`Enter a valid ${field}.`);
  }
  const date = new Date(value + "T00:00:00Z");
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new PlanError(`Enter a valid ${field}.`);
  }
  return value;
}

function decimalField(value: unknown, field: string, scale = 3, maximum = 9999999999.999): number {
  const multiplier = 10 ** scale;
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0 || value > maximum ||
      Math.round(value * multiplier) / multiplier !== value) {
    const precision = scale ? `with up to ${scale} decimal places` : "and a whole number";
    throw new PlanError(`${field} must be positive, at most ${maximum}, ${precision}.`);
  }
  return value;
}

function parseDispatch(block: any) {
  const route = textField(block?.route, "Dispatch Route", 60);
  const truckSize = decimalField(block.truckSize, "Truck Size (MT)", 2, 9999.99);
  const dispatchDate = dateField(block.dispatchDate, "Dispatch Date");
  const dayNight = block.dayNight;
  if (dayNight !== "D" && dayNight !== "N") throw new PlanError("Day/Night must be D or N.");
  const heading = `${route} ${dispatchDate.split("-").reverse().join("-")} (${truckSize} MT) (${dayNight === "D" ? "Day" : "Night"})`;
  return { heading, route, truckSize, dayNight, dispatchDate } as const;
}

function selectedMaterials(value: unknown): string[] {
  if (!Array.isArray(value) || !value.length || value.length > 9999) {
    throw new PlanError("Select raw materials in sequence to cover the total FG weight.");
  }
  const materials = value.map(material => textField(material, "RM Material No.", 18));
  if (new Set(materials).size !== materials.length) {
    throw new PlanError("Select each raw material only once per FG row.");
  }
  return materials;
}

export function parseScheduleUpload(body: any): ScheduleUpload {
  const { shift, blocks } = body || {};
  const scheduleDate = dateField(body?.scheduleDate, "Schedule Date");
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
    const dispatch = parseDispatch(block);
    const rows = block.rows.map((row: any, index: number) => {
      try {
        const materialNo = textField(row?.materialNo, "Material No.", 18);
        const description = textField(row?.description, "Material Description", 40);
        const weightPerPiece = decimalField(row?.weightPerPiece, "Weight per piece");
        const bundleSize = decimalField(row.bundleSize, "Bundle Size", 0, 9999999999);
        const quantity = decimalField(row.quantity, "Quantity", 0, 9999999999);
        const totals = calculateTotals(weightPerPiece, bundleSize, quantity);
        const totalWeight = decimalField(row.totalWeight ?? totals.totalWeight, "Total Weight in KG", 0, 9999999999);
        const rmMaterialNos = selectedMaterials(row.rmMaterialNos);
        return { materialNo, description, weightPerPiece, bundleSize, quantity,
          totalBundles: totals.totalBundles, totalWeight, rmMaterialNos };
      } catch (error) {
        if (!(error instanceof PlanError)) throw error;
        throw new PlanError(`Dispatch block ${blockIndex + 1}, material row ${index + 1}. ${error.message}`);
      }
    });
    return { ...dispatch, rows };
  });

  return { scheduleDate, shift, blocks: validated };
}
