export function planTotals(weightPerPiece, bundleSize, quantity) {
  const size = Number(bundleSize);
  const pieces = Number(quantity);
  if (!Number.isSafeInteger(size) || size <= 0 || !Number.isSafeInteger(pieces) || pieces <= 0) {
    throw new Error("Bundle Size and Quantity must be positive whole numbers.");
  }
  if (pieces % size !== 0) {
    throw new Error("Quantity must be a multiple of Bundle Size.");
  }
  const totalWeight = Math.round(Number(weightPerPiece) * pieces);
  if (!Number.isSafeInteger(totalWeight) || totalWeight <= 0) {
    throw new Error("Total weight must be a positive whole number of kilograms.");
  }
  return { totalBundles: pieces / size, totalWeight };
}

export const planColumns = [
  "Mat. No.", "Material Description", "Wt. P/P", "Bundle Size", "QTY.",
  "TOTAL BUNDLE", "TOTAL WEIGHT IN KG",
];
