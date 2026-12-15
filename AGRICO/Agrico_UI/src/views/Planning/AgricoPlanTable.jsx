import React from "react";
import TextField from "@mui/material/TextField";
import { planColumns } from "./agricoPlanTotals";
import "./agricoPlanTable.css";

export default function AgricoPlanTable({ heading, rows, onEdit, disabled }) {
  const totalsAvailable = rows.every(row => row.totalBundles != null && row.totalWeight != null);
  const totalPieces = rows.reduce((total, row) => total + (Number(row.quantity) || 0), 0);
  const totalBundles = totalsAvailable ? rows.reduce((total, row) => total + row.totalBundles, 0) : "—";
  const totalWeight = totalsAvailable ? rows.reduce((total, row) => total + row.totalWeight, 0) : "—";

  const editableCell = (row, field, label) => onEdit ? (
    <TextField
      size="small"
      type="number"
      value={row[field]}
      disabled={disabled}
      error={Boolean(row.error)}
      onChange={event => onEdit(row.seq, field, event.target.value)}
      inputProps={{ min: 1, step: 1, "aria-label": `${label} for material ${row.materialNo}, row ${row.seq}` }}
    />
  ) : row[field];

  return (
    <div className="agrico-plan-grid">
      <table className="agrico-plan-table" aria-label={heading}>
        <thead>
          <tr><th colSpan={7} className="agrico-plan-heading">{heading}</th></tr>
          <tr>{planColumns.map(column => <th key={column} scope="col">{column}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row.seq ?? index}>
              <td>{row.materialNo}</td>
              <td>{row.description}</td>
              <td>{Number(row.weightPerPiece).toFixed(3)}</td>
              <td>{editableCell(row, "bundleSize", "Bundle Size")}</td>
              <td>{editableCell(row, "quantity", "Quantity")}</td>
              <td>{row.totalBundles ?? "—"}</td>
              <td>{row.totalWeight ?? "—"}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th colSpan={4} scope="row">Total</th>
            <td>{totalsAvailable ? totalPieces : "—"}</td>
            <td>{totalBundles}</td>
            <td>{totalWeight}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
