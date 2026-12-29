import React from "react";
import Card from "@mui/material/Card";
import TextField from "@mui/material/TextField";
import DownloadForOfflineIcon from "@mui/icons-material/DownloadForOffline";
import MDBox from "components/MDBox";
import AgricoRibbon, { AgricoRibbonAction } from "./AgricoRibbon";
import { planColumns, planTableTotals } from "./agricoPlanTotals";
import { downloadPlanTable } from "./agricoPlanWorkbook";
import "./agricoPlanTable.css";

export default function AgricoPlanTable({
  title, heading, rows, onEdit, disabled, fileName, onError, actions, children, renderRawMaterials,
}) {
  const totals = planTableTotals(rows);

  const download = async () => {
    try {
      await downloadPlanTable(heading, rows, fileName);
    } catch {
      onError("Unable to download the Excel table.");
    }
  };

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
    <Card>
      <AgricoRibbon title={title}>
        {actions}
        <AgricoRibbonAction title="Download" onClick={download} disabled={disabled || !rows.length}>
          <DownloadForOfflineIcon />
        </AgricoRibbonAction>
      </AgricoRibbon>
      <MDBox px={2} py={1.5}>
        <div className="agrico-plan-grid">
          <table className="agrico-plan-table" aria-label={heading}>
            <thead>
              <tr><th colSpan={planColumns.length + Number(Boolean(renderRawMaterials))} className="agrico-plan-heading">{heading}</th></tr>
              <tr>
                {planColumns.map(column => <th key={column} scope="col">{column}</th>)}
                {renderRawMaterials && <th scope="col">Raw Materials</th>}
              </tr>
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
                  {renderRawMaterials && <td>{renderRawMaterials(row)}</td>}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th colSpan={4} scope="row">Total</th>
                <td>{totals?.pieces ?? "—"}</td>
                <td>{totals?.bundles ?? "—"}</td>
                <td>{totals?.weight ?? "—"}</td>
                {renderRawMaterials && <td />}
              </tr>
            </tfoot>
          </table>
        </div>
        {children}
      </MDBox>
    </Card>
  );
}
