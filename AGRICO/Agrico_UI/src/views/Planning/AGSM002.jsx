import React, { useEffect, useRef, useState } from "react";
import Card from "@mui/material/Card";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import DeleteIcon from "@mui/icons-material/Delete";
import RefreshIcon from "@mui/icons-material/Refresh";
import SaveIcon from "@mui/icons-material/Save";
import MDBox from "components/MDBox";
import MDButton from "components/MDButton";
import MDTypography from "components/MDTypography";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DefaultNavbar from "examples/Navbars/DefaultNavbar";
import routes from "routes";
import AgricoPlanTable from "./AgricoPlanTable";
import AgricoRibbon, { AgricoRibbonAction } from "./AgricoRibbon";
import { planRequest } from "./agricoPlanApi";
import { planTotals } from "./agricoPlanTotals";

export default function AGSM002() {
  const [planList, setPlanList] = useState(null);
  const [busy, setBusy] = useState(true);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const processing = useRef(false);

  useEffect(() => {
    let active = true;
    planRequest("agsm002", "pending").then(data => {
      if (active) setPlanList(data);
    }).catch(error => {
      if (active) setError({ message: error.message });
    }).finally(() => {
      if (active) setBusy(false);
    });
    return () => { active = false; };
  }, []);

  const refresh = async () => {
    if (busy || processing.current) return;
    setBusy(true);
    setNotice("");
    setError(null);
    try {
      setPlanList(await planRequest("agsm002", "pending"));
    } catch (error) {
      setError({ message: error.message });
    } finally {
      setBusy(false);
    }
  };

  const editRow = (scheduleId, seq, field, value) => {
    setPlanList(previous => ({
      ...previous,
      plans: previous.plans.map(plan => plan.scheduleId !== scheduleId ? plan : {
        ...plan,
        rows: plan.rows.map(row => {
          if (row.seq !== seq) return row;
          const edited = { ...row, [field]: value };
          try {
            return { ...edited, ...planTotals(edited.weightPerPiece, edited.bundleSize, edited.quantity), error: "" };
          } catch (error) {
            return { ...edited, totalBundles: null, totalWeight: null, error: error.message };
          }
        }),
      }),
    }));
  };

  const processPlan = async (plan, action) => {
    if (!plan || !planList?.canWrite || busy || processing.current) return;
    if (action === "save" && plan.rows.some(row => row.error)) return;
    processing.current = true;
    setBusy(true);
    setNotice("");
    setError(null);
    setRejecting(null);
    try {
      const body = { scheduleId: plan.scheduleId };
      if (action === "save") {
        body.rows = plan.rows.map(row => ({
          seq: row.seq, bundleSize: Number(row.bundleSize), quantity: Number(row.quantity),
        }));
      }
      const result = await planRequest("agsm002", action, body);
      setPlanList(previous => ({
        ...previous,
        plans: previous.plans.filter(item => item.scheduleId !== plan.scheduleId),
      }));
      setNotice(action === "save"
        ? `Schedule ${plan.scheduleId} confirmed (${result.rowCount} rows). Transaction ${result.transactionNo}.`
        : `Schedule ${plan.scheduleId} rejected (${result.rowCount} rows).`);
    } catch (error) {
      setError({ message: error.message, scheduleId: plan.scheduleId });
    } finally {
      processing.current = false;
      setBusy(false);
    }
  };

  return (
    <DashboardLayout>
      <DefaultNavbar routes={routes} module="Planning & Scheduling" page="Plan Confirmation" />
      <MDBox pt={10} pb={3}>
        <Card>
          <AgricoRibbon title="Filters">
            <AgricoRibbonAction title="Refresh" onClick={refresh} disabled={busy}>
              <RefreshIcon />
            </AgricoRibbonAction>
          </AgricoRibbon>
          <MDBox px={2} py={1.5}>
            <div className="agrico-plan-actions">
              {planList && <MDTypography variant="body2">{planList.plant.label} · Current month</MDTypography>}
              <MDTypography role="status" variant="caption">{busy ? "Processing…" : notice}</MDTypography>
            </div>
            {error && !error.scheduleId &&
              <MDTypography role="alert" variant="body2" color="error" mt={1}>{error.message}</MDTypography>}
            {!busy && planList?.plans.length === 0 &&
              <MDTypography variant="body2" mt={1}>No plans are waiting for confirmation this month.</MDTypography>}
          </MDBox>
        </Card>
        {planList?.plans.map(plan => {
          const invalid = plan.rows.find(row => row.error);
          return (
            <MDBox key={plan.scheduleId} mt={5}>
              <AgricoPlanTable
                title={`Schedule ${plan.scheduleId} · ${plan.scheduleDate} · Shift ${plan.shift}`}
                heading={plan.heading} rows={plan.rows} disabled={busy}
                fileName={`AGSM002_Schedule_${plan.scheduleId}.xlsx`}
                onError={message => setError({ message, scheduleId: plan.scheduleId })}
                onEdit={planList.canWrite ? (seq, field, value) => editRow(plan.scheduleId, seq, field, value) : null}
                actions={planList.canWrite && (
                  <>
                    <AgricoRibbonAction title="Save" disabled={busy || Boolean(invalid)}
                      onClick={() => processPlan(plan, "save")}><SaveIcon /></AgricoRibbonAction>
                    <AgricoRibbonAction title="Delete" disabled={busy}
                      onClick={() => setRejecting(plan)}><DeleteIcon /></AgricoRibbonAction>
                  </>
                )}
              >
                {error?.scheduleId === plan.scheduleId &&
                  <MDTypography color="error" role="alert" variant="body2" mt={1}>{error.message}</MDTypography>}
                {invalid && <MDTypography color="error" role="alert" variant="caption">
                  Row {invalid.seq}. {invalid.error}
                </MDTypography>}
              </AgricoPlanTable>
            </MDBox>
          );
        })}
        <Dialog open={Boolean(rejecting)} onClose={() => setRejecting(null)} aria-labelledby="reject-agrico-plan">
          <DialogTitle id="reject-agrico-plan">Delete schedule {rejecting?.scheduleId}?</DialogTitle>
          <DialogContent>
            <DialogContentText>The plan will be marked rejected and removed from the pending list.</DialogContentText>
          </DialogContent>
          <DialogActions>
            <MDButton color="secondary" size="small" onClick={() => setRejecting(null)}>Cancel</MDButton>
            <MDButton color="error" size="small" onClick={() => processPlan(rejecting, "reject")}>Delete plan</MDButton>
          </DialogActions>
        </Dialog>
      </MDBox>
    </DashboardLayout>
  );
}
