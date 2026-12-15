import React, { useEffect, useRef, useState } from "react";
import Card from "@mui/material/Card";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import MDBox from "components/MDBox";
import MDButton from "components/MDButton";
import MDTypography from "components/MDTypography";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DefaultNavbar from "examples/Navbars/DefaultNavbar";
import routes from "routes";
import AgricoPlanTable from "./AgricoPlanTable";
import { planRequest } from "./agricoPlanApi";
import { planTotals } from "./agricoPlanTotals";

export default function AGSM002() {
  const [planList, setPlanList] = useState(null);
  const [busy, setBusy] = useState(true);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [rejecting, setRejecting] = useState(null);
  const processing = useRef(false);

  useEffect(() => {
    let active = true;
    planRequest("agsm002", "pending").then(data => {
      if (active) setPlanList(data);
    }).catch(error => {
      if (active) setError(error.message);
    }).finally(() => {
      if (active) setBusy(false);
    });
    return () => { active = false; };
  }, []);

  const refresh = async () => {
    if (busy || processing.current) return;
    setBusy(true);
    setNotice("");
    setError("");
    try {
      setPlanList(await planRequest("agsm002", "pending"));
    } catch (error) {
      setError(error.message);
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
    setError("");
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
      setError(error.message);
    } finally {
      processing.current = false;
      setBusy(false);
    }
  };

  return (
    <DashboardLayout>
      <DefaultNavbar routes={routes} module="Planning & Scheduling" page="Plan Confirmation" />
      <MDBox pt={9} pb={3}>
        <Card>
          <MDBox p={2}>
            <div className="agrico-plan-actions">
              {planList && <MDTypography variant="body2">{planList.plant.label} · Current month</MDTypography>}
              <MDButton size="small" color="info" onClick={refresh} disabled={busy}>Refresh</MDButton>
              <MDTypography role="status" variant="caption">{busy ? "Processing…" : notice}</MDTypography>
            </div>
            {error && <MDTypography role="alert" variant="body2" color="error" mt={1}>{error}</MDTypography>}
            {!busy && planList?.plans.length === 0 &&
              <MDTypography variant="body2" mt={1}>No plans are waiting for confirmation this month.</MDTypography>}
          </MDBox>
        </Card>
        {planList?.plans.map(plan => {
          const invalid = plan.rows.find(row => row.error);
          return (
            <MDBox key={plan.scheduleId} mt={2}>
              <Card>
                <MDBox p={2}>
                  <MDBox display="flex" alignItems="center" justifyContent="space-between" gap={1} mb={1} flexWrap="wrap">
                    <MDTypography variant="caption">
                      Schedule {plan.scheduleId} · {plan.scheduleDate} · Shift {plan.shift}
                    </MDTypography>
                    {planList.canWrite && <div className="agrico-plan-actions">
                      <MDButton size="small" color="success" disabled={busy || Boolean(invalid)}
                        onClick={() => processPlan(plan, "save")}>Save</MDButton>
                      <MDButton size="small" color="error" disabled={busy}
                        onClick={() => setRejecting(plan)}>Delete</MDButton>
                    </div>}
                  </MDBox>
                  <AgricoPlanTable heading={plan.heading} rows={plan.rows} disabled={busy}
                    onEdit={planList.canWrite ? (seq, field, value) => editRow(plan.scheduleId, seq, field, value) : null} />
                  {invalid && <MDTypography color="error" role="alert" variant="caption">
                    Row {invalid.seq}. {invalid.error}
                  </MDTypography>}
                </MDBox>
              </Card>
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
