import React, { useState } from "react";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import TextField from "@mui/material/TextField";
import MDButton from "components/MDButton";
import MDTypography from "components/MDTypography";
import { kgText, previewRawMaterials } from "./agricoRawMaterials";

export default function AgricoRawMaterialDialog({ row, stock, available, onClose, onApply }) {
  const [sequences, setSequences] = useState(() => new Map(
    row.rmMaterialNos.map((materialNo, index) => [materialNo, String(index + 1)])
  ));
  const ordered = [...sequences].sort((a, b) => Number(a[1]) - Number(b[1]));
  const sequenceValid = ordered.every(([, sequence], index) => /^\d+$/.test(sequence) && Number(sequence) === index + 1);
  const materialNos = ordered.map(([materialNo]) => materialNo);
  const stockNumbers = new Set(stock.map(({ materialNo }) => materialNo));
  const displayStock = stock.concat(
    materialNos.filter(materialNo => !stockNumbers.has(materialNo)).map(materialNo => ({ materialNo }))
  );
  const preview = previewRawMaterials(sequenceValid ? materialNos : [], available, row.totalWeight);
  const complete = sequenceValid && !preview.outstanding && !preview.error;

  const changeSequence = (materialNo, sequence) => {
    setSequences(previous => {
      const next = new Map(previous);
      if (sequence === "") next.delete(materialNo);
      else next.set(materialNo, sequence);
      return next;
    });
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="md" aria-labelledby="agrico-rm-title">
      <DialogTitle id="agrico-rm-title">Raw materials for FG row {row.seq} · {row.materialNo}</DialogTitle>
      <DialogContent>
        <MDTypography variant="body2" mb={1} role="status">
          Required {kgText(row.totalWeight)} kg · Unassigned {kgText(preview.outstanding)} kg
        </MDTypography>
        <MDTypography variant="caption">
          Enter sequence numbers starting at 1. The available weight accounts for earlier workbook rows,
          and changes here update the remaining stock for later rows.
        </MDTypography>
        {(!sequenceValid || preview.error) && (
          <MDTypography role="alert" variant="body2" color="error" mt={1}>
            {sequenceValid ? preview.error : "Use unique, consecutive sequence numbers starting at 1."}
          </MDTypography>
        )}
        {!stock.length && <MDTypography variant="body2">No received stock is available.</MDTypography>}
        {displayStock.length > 0 && (
          <div className="agrico-plan-grid">
            <table className="agrico-plan-table" aria-label="Received raw material stock">
              <thead>
                <tr>
                  <th scope="col">Material No.</th>
                  <th scope="col">Material Description</th>
                  <th scope="col">Available (kg)</th>
                  <th scope="col">Sequence</th>
                </tr>
              </thead>
              <tbody>
                {displayStock.map(material => {
                  const materialNo = material.materialNo;
                  const balance = available.get(materialNo) ?? 0;
                  const selected = sequences.has(materialNo);
                  return (
                    <tr key={materialNo}>
                      <td>{materialNo}</td>
                      <td>{material.description}</td>
                      <td>{kgText(balance)}</td>
                      <td>
                        <TextField size="small" type="number" value={sequences.get(materialNo) ?? ""}
                          disabled={!selected && (!balance || complete)}
                          onChange={event => changeSequence(materialNo, event.target.value)}
                          inputProps={{ min: 1, step: 1, "aria-label": `Sequence for ${materialNo}` }} />
                        {preview.allocations.has(materialNo) &&
                          <MDTypography variant="caption" display="block">
                            Assigned {kgText(preview.allocations.get(materialNo))} kg
                          </MDTypography>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </DialogContent>
      <DialogActions>
        <MDButton size="small" color="secondary" onClick={onClose}>Cancel</MDButton>
        <MDButton size="small" color="info" onClick={() => onApply(materialNos)} disabled={!complete}>
          Apply Selection
        </MDButton>
      </DialogActions>
    </Dialog>
  );
}
