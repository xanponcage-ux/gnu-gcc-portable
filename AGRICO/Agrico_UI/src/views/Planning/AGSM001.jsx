import React, { useEffect, useMemo, useRef, useState } from "react";
import Card from "@mui/material/Card";
import Grid from "@mui/material/Grid";
import MDBox from "components/MDBox";
import MDButton from "components/MDButton";
import MDTypography from "components/MDTypography";
import TextField from "@mui/material/TextField";
import MenuItem from "@mui/material/MenuItem";
import ClearAllIcon from "@mui/icons-material/ClearAll";
import SaveIcon from "@mui/icons-material/Save";
import { AdapterDateFns } from "@mui/x-date-pickers/AdapterDateFns";
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";
import { MobileDatePicker } from "@mui/x-date-pickers/MobileDatePicker";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DefaultNavbar from "examples/Navbars/DefaultNavbar";
import routes from "routes";
import AgricoPlanTable from "./AgricoPlanTable";
import AgricoRawMaterialDialog from "./AgricoRawMaterialDialog";
import { reconcileRawMaterials } from "./agricoRawMaterials";
import AgricoRibbon, { AgricoRibbonAction } from "./AgricoRibbon";
import { planRequest } from "./agricoPlanApi";
import { downloadScheduleSample, readScheduleFile } from "./agricoPlanWorkbook";

const blankUpload = { blocks: [], rowCount: 0 };
const shifts = ["A", "B", "C"];

function dateValue(date) {
  if (!date || !Number.isFinite(date.getTime())) return "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export default function AGSM001() {
  const [access, setAccess] = useState(null);
  const [scheduleDate, setScheduleDate] = useState(null);
  const [shift, setShift] = useState("");
  const [customSubject, setCustomSubject] = useState(null);
  const [upload, setUpload] = useState(blankUpload);
  const [stock, setStock] = useState([]);
  const [allocating, setAllocating] = useState(null);
  const [fileName, setFileName] = useState("");
  const [busy, setBusy] = useState(true);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const fileInput = useRef(null);
  const saving = useRef(false);
  const includedBlocks = useMemo(() => upload.blocks
    .map(block => ({ ...block, rows: block.rows.filter(row => !row.excluded) }))
    .filter(block => block.rows.length > 0), [upload.blocks]);
  const { status } = useMemo(() => reconcileRawMaterials(includedBlocks, stock), [includedBlocks, stock]);
  const allAllocated = status.size > 0 && [...status.values()].every(row => row.complete);
  const excludedCount = upload.rowCount - status.size;
  const routesInPlan = [...new Set(includedBlocks.map(block => block.route))];
  const proposedSubject = routesInPlan.length ? `Dispatch Plan from ${routesInPlan.join(", ")}` : "";
  const subject = customSubject ?? (proposedSubject.length <= 200 ? proposedSubject : "Agrico Dispatch Plan");

  useEffect(() => {
    let active = true;
    planRequest("agsm001", "defaults").then(details => {
      if (!active) return;
      setAccess(details);
      setScheduleDate(new Date(details.scheduleDate + "T00:00:00"));
      setShift(shifts.includes(details.shift) ? details.shift : "");
    }).catch(error => {
      if (active) setError(error.message);
    }).finally(() => {
      if (active) setBusy(false);
    });
    return () => { active = false; };
  }, []);

  const clearUpload = () => {
    setUpload(blankUpload);
    setStock([]);
    setAllocating(null);
    setFileName("");
    setCustomSubject(null);
    setNotice("");
    setError("");
    if (fileInput.current) fileInput.current.value = "";
  };

  const loadStock = async () => {
    const { materials } = await planRequest("agsm001", "rawMaterials");
    if (!Array.isArray(materials)) throw new Error("Unable to load raw material stock.");
    setStock(materials);
  };

  const uploadSchedule = async event => {
    const file = event.target.files?.[0];
    if (!file || !access?.canWrite || busy) return;
    clearUpload();
    setBusy(true);
    try {
      const schedule = await readScheduleFile(file);
      await loadStock();
      setUpload(schedule);
      setFileName(file.name);
      const truckPlans = schedule.blocks.length === 1 ? "truck plan" : "truck plans";
      const materialRows = schedule.rowCount === 1 ? "FG material row" : "FG material rows";
      setNotice(`Loaded ${schedule.blocks.length} dispatch ${truckPlans} across ${schedule.rowCount} ${materialRows}.`);
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  };

  const updateRow = (seq, update) => {
    setUpload(previous => ({
      ...previous,
      blocks: previous.blocks.map(block => ({
        ...block,
        rows: block.rows.map(row => row.seq === seq ? update(row) : row),
      })),
    }));
    setError("");
  };

  const applyRawMaterials = (rmMaterialNos) => {
    updateRow(allocating.seq, row => ({ ...row, rmMaterialNos }));
    setAllocating(null);
  };

  const saveSchedule = async () => {
    if (!access?.canWrite || busy || saving.current || !allAllocated) return;
    const date = dateValue(scheduleDate);
    if (!date || !shift || !subject.trim()) {
      setError("Enter the Schedule Date, Shift and Subject Title.");
      return;
    }

    saving.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const saved = await planRequest("agsm001", "save", {
        scheduleDate: date,
        shift,
        subject: subject.trim(),
        blocks: includedBlocks,
      });
      clearUpload();
      const message = `${saved.message} Schedule ID ${saved.scheduleId} · ${saved.rowCount} material row(s).`;
      const mailNotice = saved.mailSent ? "Dispatch email sent." : "Dispatch email could not be sent.";
      setNotice([message, mailNotice, !saved.mailSent && saved.mailMessage].filter(Boolean).join(" "));
    } catch (error) {
      setError(error.message);
      if (error.status === 409) {
        try {
          await loadStock();
        } catch (stockError) {
          setError([error.message, stockError.message].join(" "));
        }
      }
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };

  const downloadSample = async () => {
    try {
      await downloadScheduleSample(dateValue(scheduleDate));
    } catch {
      setError("Unable to download the Excel sample.");
    }
  };

  return (
    <DashboardLayout>
      <DefaultNavbar routes={routes} module="Planning & Scheduling" page="Planning" />
      <MDBox pt={10} pb={3}>
        <Card>
          <AgricoRibbon title="Filters">
            <AgricoRibbonAction title="Clear Upload" disabled={busy || !fileName} onClick={clearUpload}>
              <ClearAllIcon />
            </AgricoRibbonAction>
            <AgricoRibbonAction title="Save" onClick={saveSchedule} disabled={busy || !access?.canWrite || !allAllocated}>
              <SaveIcon />
            </AgricoRibbonAction>
          </AgricoRibbon>
          <MDBox px={2} py={1.5}>
            {error && <MDTypography role="alert" variant="body2" color="error" mb={1}>{error}</MDTypography>}
            {busy && !access && <MDTypography variant="body2">Loading schedule defaults…</MDTypography>}
            {access && (
              <>
                <Grid container spacing={1.5} alignItems="center" mb={1}>
                  <Grid item xs={12} sm={4} md={3}>
                    <TextField label="Plant" value={access.plant.label} size="small" fullWidth
                      InputProps={{ readOnly: true }} />
                  </Grid>
                  <Grid item xs={7} sm={5} md={2.5}>
                    <LocalizationProvider dateAdapter={AdapterDateFns}>
                      <MobileDatePicker label="Schedule Date" value={scheduleDate} format="dd-MMM-yyyy"
                        disabled={busy || !access.canWrite} onChange={setScheduleDate} closeOnSelect
                        slotProps={{ textField: { id: "agsm001-schedule-date", size: "small", fullWidth: true } }} />
                    </LocalizationProvider>
                  </Grid>
                  <Grid item xs={5} sm={3} md={1.5}>
                    <TextField label="Shift" select fullWidth size="small" value={shift}
                      onChange={event => setShift(event.target.value)} disabled={busy || !access.canWrite}>
                      {shifts.map(value => <MenuItem value={value} key={value}>{value}</MenuItem>)}
                    </TextField>
                  </Grid>
                  <Grid item xs={12} md={5}>
                    <TextField label="Subject Title" value={subject} size="small" fullWidth
                      inputProps={{ maxLength: 200 }} disabled={busy || !access.canWrite}
                      onChange={event => setCustomSubject(event.target.value)} />
                  </Grid>
                </Grid>
                <div className="agrico-plan-actions">
                  <input
                    type="file"
                    aria-label="Upload schedule Excel"
                    accept=".xlsx"
                    ref={fileInput}
                    hidden
                    disabled={busy || !access.canWrite}
                    onChange={uploadSchedule}
                  />
                  <MDButton size="small" color="info" disabled={busy} onClick={downloadSample}>
                    Download Sample
                  </MDButton>
                  <MDButton size="small" color="info" disabled={busy || !access.canWrite}
                    onClick={() => fileInput.current?.click()}>
                    Upload Schedule
                  </MDButton>
                  <MDTypography role="status" variant="caption">
                    {busy ? "Processing…" : notice} {fileName && `(${fileName})`}
                    {excludedCount > 0 && ` · ${excludedCount} excluded`}
                  </MDTypography>
                </div>
                {!busy && upload.rowCount > 0 && !allAllocated && (
                  <MDTypography variant="caption" display="block">
                    {status.size
                      ? "Allocate the full weight for every included FG row before saving."
                      : "Restore at least one FG row to save."}
                  </MDTypography>
                )}
              </>
            )}
          </MDBox>
        </Card>
        {upload.blocks.map((block, index) => (
          <MDBox mt={5} key={index}>
            <AgricoPlanTable title="Dispatch Preview" heading={block.heading} rows={block.rows}
              fileName={`AGSM001_Dispatch_${index + 1}.xlsx`} onError={setError} disabled={busy}
              onToggleRow={access?.canWrite
                ? seq => updateRow(seq, row => ({ ...row, excluded: !row.excluded }))
                : undefined}
              renderRawMaterials={row => row.excluded ? "Excluded" : (
                <>
                  <MDButton size="small" color="info" disabled={busy || !access?.canWrite}
                    aria-label={`Select raw materials for FG row ${row.seq}`} onClick={() => setAllocating(row)}>
                    {status.get(row.seq)?.complete ? "Edit Selection" : "Select RM"}
                  </MDButton>
                  <MDTypography variant="caption" display="block">
                    {status.get(row.seq)?.complete
                      ? `${row.rmMaterialNos.length} material(s) assigned`
                      : status.get(row.seq)?.error}
                  </MDTypography>
                </>
              )} />
          </MDBox>
        ))}
        {allocating && <AgricoRawMaterialDialog key={allocating.seq} row={allocating} stock={stock}
          available={reconcileRawMaterials(includedBlocks, stock, allocating.seq).available}
          onClose={() => setAllocating(null)} onApply={applyRawMaterials} />}
      </MDBox>
    </DashboardLayout>
  );
}
