import React, { useEffect, useRef, useState } from "react";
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
  const [subject, setSubject] = useState("");
  const [upload, setUpload] = useState(blankUpload);
  const [fileName, setFileName] = useState("");
  const [busy, setBusy] = useState(true);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const fileInput = useRef(null);
  const saving = useRef(false);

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
    setFileName("");
    setSubject("");
    setNotice("");
    setError("");
    if (fileInput.current) fileInput.current.value = "";
  };

  const uploadSchedule = async event => {
    const file = event.target.files?.[0];
    if (!file || !access?.canWrite || busy) return;
    clearUpload();
    setBusy(true);
    try {
      const schedule = await readScheduleFile(file);
      setUpload(schedule);
      setFileName(file.name);
      const routes = [...new Set(schedule.blocks.map(block => block.route))];
      const proposedSubject = `Dispatch Plan from ${routes.join(", ")}`;
      setSubject(proposedSubject.length <= 200 ? proposedSubject : "Agrico Dispatch Plan");
      setNotice(`Loaded ${schedule.rowCount} material rows in ${schedule.blocks.length} dispatch blocks.`);
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  };

  const saveSchedule = async () => {
    if (!access?.canWrite || busy || saving.current || !upload.rowCount) return;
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
        blocks: upload.blocks,
      });
      clearUpload();
      const message = `Saved ${saved.rowCount} material rows. Schedule IDs ${saved.scheduleIds.join(", ")}.`;
      const mailNotice = saved.mailSent ? "Dispatch email sent." : "Dispatch email could not be sent.";
      setNotice([message, mailNotice, !saved.mailSent && saved.mailMessage].filter(Boolean).join(" "));
    } catch (error) {
      setError(error.message);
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
      <DefaultNavbar routes={routes} module="Planning & Scheduling" page="Plan Upload" />
      <MDBox pt={10} pb={3}>
        <Card>
          <AgricoRibbon title="Filters">
            <AgricoRibbonAction title="Clear Upload" disabled={busy || !fileName} onClick={clearUpload}>
              <ClearAllIcon />
            </AgricoRibbonAction>
            <AgricoRibbonAction title="Save" onClick={saveSchedule} disabled={busy || !access?.canWrite || !upload.rowCount}>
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
                      <MobileDatePicker label="Schedule Date" value={scheduleDate} inputFormat="dd-MMM-yyyy"
                        disabled={busy || !access.canWrite} onChange={setScheduleDate} closeOnSelect
                        renderInput={params => <TextField {...params} id="agsm001-schedule-date" size="small" fullWidth />} />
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
                      onChange={event => setSubject(event.target.value)} />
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
                  </MDTypography>
                </div>
              </>
            )}
          </MDBox>
        </Card>
        {upload.blocks.map((block, index) => (
          <MDBox mt={5} key={index}>
            <AgricoPlanTable title="Dispatch Preview" heading={block.heading} rows={block.rows}
              fileName={`AGSM001_Dispatch_${index + 1}.xlsx`} onError={setError} disabled={busy} />
          </MDBox>
        ))}
      </MDBox>
    </DashboardLayout>
  );
}
