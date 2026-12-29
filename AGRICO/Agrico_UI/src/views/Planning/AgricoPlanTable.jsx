import React from "react";
import Card from "@mui/material/Card";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import UndoIcon from "@mui/icons-material/Undo";
import TextField from "@mui/material/TextField";
import DownloadForOfflineIcon from "@mui/icons-material/DownloadForOffline";
import MDBox from "components/MDBox";
import AgricoRibbon, { AgricoRibbonAction } from "./AgricoRibbon";
import { planColumns, planTableTotals } from "./agricoPlanTotals";
import { downloadPlanTable } from "./agricoPlanWorkbook";
import "./agricoPlanTable.css";

export default function AgricoPlanTable({
  title, heading, rows, onEdit, disabled, fileName, onError, actions, children, renderRawMaterials, onToggleRow,
}) {
  const includedRows = onToggleRow ? rows.filter(row => !row.excluded) : rows;
  const totals = planTableTotals(includedRows);
  const columnCount = planColumns.length + Number(Boolean(renderRawMaterials)) + Number(Boolean(onToggleRow));

  const download = async () => {
    try {
      await downloadPlanTable(heading, includedRows, fileName);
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
        <AgricoRibbonAction title="Download" onClick={download} disabled={disabled || !includedRows.length}>
          <DownloadForOfflineIcon />
        </AgricoRibbonAction>
      </AgricoRibbon>
      <MDBox px={2} py={1.5}>
        <div className="agrico-plan-grid">
          <table className="agrico-plan-table" aria-label={heading}>
            <thead>
              <tr><th colSpan={columnCount} className="agrico-plan-heading">{heading}</th></tr>
              <tr>
                {planColumns.map(column => <th key={column} scope="col">{column}</th>)}
                {renderRawMaterials && <th scope="col">Raw Materials</th>}
                {onToggleRow && <th scope="col">Action</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => {
                const excluded = onToggleRow && row.excluded;
                const action = excluded ? "Restore FG row" : "Delete FG row";
                return (
                  <tr key={row.seq ?? index} className={excluded ? "agrico-plan-excluded-row" : undefined}>
                    <td>{row.materialNo}</td>
                    <td>{row.description}</td>
                    <td>{Number(row.weightPerPiece).toFixed(3)}</td>
                    <td>{editableCell(row, "bundleSize", "Bundle Size")}</td>
                    <td>{editableCell(row, "quantity", "Quantity")}</td>
                    <td>{row.totalBundles ?? "—"}</td>
                    <td>{row.totalWeight ?? "—"}</td>
                    {renderRawMaterials && <td>{renderRawMaterials(row)}</td>}
                    {onToggleRow && (
                      <td className="agrico-plan-row-action">
                        <Tooltip title={action} arrow>
                          <span>
                            <IconButton size="small" type="button" disabled={disabled}
                              color={excluded ? "info" : "error"} onClick={() => onToggleRow(row.seq)}
                              aria-label={`${action} ${row.seq}`}>
                              {excluded ? <UndoIcon fontSize="small" /> : <DeleteOutlineIcon fontSize="small" />}
                            </IconButton>
                          </span>
                        </Tooltip>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <th colSpan={4} scope="row">Total</th>
                <td>{totals?.pieces ?? "—"}</td>
                <td>{totals?.bundles ?? "—"}</td>
                <td>{totals?.weight ?? "—"}</td>
                {renderRawMaterials && <td />}
                {onToggleRow && <td />}
              </tr>
            </tfoot>
          </table>
        </div>
        {children}
      </MDBox>
    </Card>
  );
}
