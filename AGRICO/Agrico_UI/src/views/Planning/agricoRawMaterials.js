export const kgText = kilograms => kilograms.toLocaleString("en-IN");

export function previewRawMaterials(materialNos, available, totalWeight) {
  const allocations = new Map();
  let outstanding = totalWeight;
  for (const materialNo of materialNos) {
    if (!outstanding) {
      return { allocations, outstanding, error: `Remove ${materialNo}. The FG weight is already covered.` };
    }
    const balance = available.get(materialNo) ?? 0;
    if (balance <= 0) {
      return { allocations, outstanding, error: `No stock remains for ${materialNo}.` };
    }
    const allocated = Math.min(outstanding, balance);
    allocations.set(materialNo, allocated);
    outstanding -= allocated;
  }
  return { allocations, outstanding, error: "" };
}

export function reconcileRawMaterials(blocks, stock, beforeSeq = Infinity) {
  const available = new Map(stock.map(row => [row.materialNo, row.availableKg]));
  const status = new Map();
  for (const row of blocks.flatMap(block => block.rows)) {
    if (row.seq >= beforeSeq) break;
    const { allocations, outstanding, error } = previewRawMaterials(row.rmMaterialNos, available, row.totalWeight);
    status.set(row.seq, {
      complete: !error && !outstanding,
      error: error || (outstanding ? `${kgText(outstanding)} kg unassigned` : ""),
    });
    for (const [materialNo, used] of allocations) {
      available.set(materialNo, available.get(materialNo) - used);
    }
  }
  return { available, status };
}
