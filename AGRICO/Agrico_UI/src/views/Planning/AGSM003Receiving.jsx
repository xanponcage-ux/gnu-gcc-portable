import React, { useEffect, useRef, useState } from "react";
import Grid from "@mui/material/Grid";
import Card from "@mui/material/Card";
import Tabs from "@mui/material/Tabs";
import Tab from "@mui/material/Tab";
import ClearAllIcon from "@mui/icons-material/ClearAll";
import DownloadForOfflineIcon from "@mui/icons-material/DownloadForOffline";
import SaveIcon from "@mui/icons-material/Save";
import MDBox from "components/MDBox";
import MDTypography from "components/MDTypography";
import MDInput from "components/MDInput";
import MDButton from "components/MDButton";
import ReactSelect from "components/Select/ReactSelect";
import { TabulatorFull as Tabulator } from "tabulator-tables";
import alertify from "alertifyjs";
import axiosAPI from "../../axiosAPI";
import { GetAuthorization } from "../../utils";
import AgricoRibbon, { AgricoRibbonAction } from "./AgricoRibbon";
import { readAgricoResponse } from "./agricoApiResponse";

const emptyResult = { columns: [], rows: [] };
// Columns are restricted to fields populated in the supplied plant-4603 samples.
// Keep the original row objects intact for receiving and invoice selection.
const visibleFields = new Set([
  "EIC_ID_MESSAGE", "EIC_READ_FLAG", "EIC_SOURCE_ID", "EIC_ID_COIL",
  "EIC_CD_CURR_PROC", "EIC_CD_QLTY_ACTL", "EIC_CD_QLTY_AIM",
  "EIC_CD_STATUS", "EIC_TS_CREATION", "EIC_FL_HOLD",
  "EIC_FL_REPROC_REQD", "EIC_IDIA", "EIC_LENGTH",
  "EIC_MS_GROSS_ACTL", "EIC_MS_GROSS_CAL", "EIC_MS_PIECE_ACTL",
  "EIC_MS_PIECE_CAL", "EIC_ODIA", "EIC_CD_PROD", "EIC_SEC1",
  "EIC_SEC2", "EIC_ID_PAR_COIL_NO", "EIC_ID_FIRST_PAR",
  "EIC_CD_ST_ACTL", "EIC_TS_COIL_CREATE", "EIC_TS_REC_CREATE",
  "EIC_MS_SLEEVE", "EIC_CD_EPA", "EIC_NO_INVOICE", "EIC_ITEM_NO",
  "EIC_NO_MATNR", "EIC_DT_INVOICE", "EIC_NO_DELIVERY",
  "EIC_BASIC_VALUE", "EIC_BASIC_EX_DUTY", "EIC_CD_PLANT",
  "EIC_RECV_STATUS", "EIC_SOURCE_PLANT", "EIC_DELV_ITEM",
  "EIC_PROG_ID", "EIC_SOURCE_STOR_LOC", "EIC_SOURCE_PGM",
  "EIC_ERROR_CD", "EIC_UOM", "EIC_MOTHER_MILL_PLANT",
  "EIC_UPD_ID", "EIC_UPD_DATE"
]);
const fieldTitles = {
  EIC_ID_MESSAGE: "Message ID", EIC_READ_FLAG: "Read Flag",
  EIC_SOURCE_ID: "Source ID", EIC_ID_COIL: "Batch ID",
  EIC_CD_CURR_PROC: "Current Process", EIC_CD_QLTY_ACTL: "Actual Quality",
  EIC_CD_QLTY_AIM: "Aim Quality", EIC_CD_STATUS: "Status",
  EIC_TS_CREATION: "Creation Date", EIC_FL_HOLD: "Hold",
  EIC_FL_REPROC_REQD: "Reprocess Required", EIC_IDIA: "Inner Diameter",
  EIC_LENGTH: "Length", EIC_MS_GROSS_ACTL: "Actual Gross Wt (MT)",
  EIC_MS_GROSS_CAL: "Calculated Gross Wt (MT)",
  EIC_MS_PIECE_ACTL: "Actual Piece Wt (MT)",
  EIC_MS_PIECE_CAL: "Calculated Piece Wt (MT)",
  EIC_MS_SLEEVE: "Sleeve Wt (MT)", EIC_ODIA: "Outer Diameter",
  EIC_CD_PROD: "Product", EIC_SEC1: "Section 1",
  EIC_SEC2: "Section 2", EIC_ID_PAR_COIL_NO: "Parent Batch",
  EIC_ID_FIRST_PAR: "First Parent Batch", EIC_CD_ST_ACTL: "Actual State",
  EIC_TS_COIL_CREATE: "Coil Created", EIC_TS_REC_CREATE: "Record Created",
  EIC_CD_EPA: "EPA Code", EIC_NO_INVOICE: "Invoice No",
  EIC_ITEM_NO: "Item No", EIC_NO_MATNR: "Material No",
  EIC_DT_INVOICE: "Invoice Date", EIC_NO_DELIVERY: "Delivery No",
  EIC_BASIC_VALUE: "Basic Value", EIC_BASIC_EX_DUTY: "Basic Excise Duty",
  EIC_CD_PLANT: "Plant", EIC_RECV_STATUS: "Receive Status",
  EIC_SOURCE_PLANT: "Source Plant", EIC_DELV_ITEM: "Delivery Item",
  EIC_PROG_ID: "Program ID", EIC_SOURCE_STOR_LOC: "Source Storage Location",
  EIC_SOURCE_PGM: "Source Program", EIC_ERROR_CD: "Error Code",
  EIC_UOM: "UOM", EIC_MOTHER_MILL_PLANT: "Mother Mill Plant",
  EIC_UPD_ID: "Updated By", EIC_UPD_DATE: "Updated On",
};
const massFields = ["EIC_MS_GROSS_ACTL", "EIC_MS_GROSS_CAL",
  "EIC_MS_PIECE_ACTL", "EIC_MS_PIECE_CAL", "EIC_MS_SLEEVE"];
const dimensionFields = ["EIC_IDIA", "EIC_ODIA", "EIC_SEC1", "EIC_SEC2", "EIC_LENGTH"];
const isDateField = field => /^(EIC_DT_|EIC_TS_|EIC_.*_TIMESTAMP|EIC_UPD_DATE)/.test(field);
const displayDate = value => {
  if (value == null || value === "") return "";
  const raw = String(value);
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  // UTC fields from Oracle are rendered without browser-timezone date shifts.
  const parts = raw.match(/^(\\d{4})-(\\d{2})-(\\d{2})(?:T(\\d{2}):(\\d{2})(?::(\\d{2}))?)?/);
  if (parts) return `${parts[3]}-${parts[2]}-${parts[1]}${parts[4] ? ` ${parts[4]}:${parts[5]}:${parts[6] || "00"}` : ""}`;
  return raw;
};
const displayNumber = (value, precision) => {
  if (value == null || String(value).trim() === "") return "";
  const number = Number(value);
  return Number.isFinite(number) ? number.toFixed(precision) : String(value);
};
const columnOrder = fields => {
  const ordered = ["EIC_ID_MESSAGE", "EIC_READ_FLAG", "EIC_SOURCE_ID",
    "EIC_ID_COIL", "EIC_CD_STATUS", ...massFields, ...dimensionFields];
  return [...new Set([...ordered, ...fields])].filter(field => fields.includes(field));
};

// Rendered inside AGSM003's existing authorized page. AGSM004 keeps its report.
export default function AGSM003Receiving({ plants, initialPlant, readOnly }) {
  const defaults = {
    Plant: initialPlant?.value || "", view: "intransit", invoiceDate: "",
    invoiceNo: "", deliveryNo: "", coilId: "",
  };
  const [filters, setFilters] = useState(defaults);
  const [result, setResult] = useState(emptyResult);
  const [loadedFilters, setLoadedFilters] = useState("");
  const [busy, setBusy] = useState(false);
  const [selectedCount, setSelectedCount] = useState(0);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const tableElement = useRef(null);
  const table = useRef(null);
  const busyRef = useRef(false);
  const mounted = useRef(true);

  const showError = (text) => {
    if (!mounted.current) return;
    setMessage(text);
    setFailed(true);
  };

  const fetchRows = async (next) => {
    setResult(emptyResult);
    setLoadedFilters("");
    const token = await GetAuthorization();
    const response = await axiosAPI.post("api/agsm003/getReceivingCoils", next, {
      headers: { Authorization: "Bearer " + token.accessToken },
    });
    const data = readAgricoResponse(response, "Unable to fetch coils. Please retry.");
    if (!Array.isArray(data.columns) || !Array.isArray(data.rows)) {
      throw new Error(data.message || "Unable to fetch coils. Please retry.");
    }
    if (mounted.current) {
      setResult(data);
      setLoadedFilters(JSON.stringify(next));
    }
  };

  const load = async (next) => {
    if (busyRef.current) return;
    if (!next.Plant) return showError("Please select Plant");
    busyRef.current = true;
    setBusy(true);
    setMessage("");
    try {
      await fetchRows(next);
    } catch (error) {
      showError(error.message || "Unable to fetch coils. Please retry.");
    } finally {
      busyRef.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  useEffect(() => {
    mounted.current = true;
    if (defaults.Plant) load(defaults);
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    setSelectedCount(0);
    if (!result.rows.length) return;
    const selectable = filters.view === "intransit";
    const fields = columnOrder(result.columns.filter(field => visibleFields.has(field)));
    const columns = fields.map(field => ({
      field,
      title: fieldTitles[field] || field.replace(/^EIC_/, "").replace(/_/g, " "),
      formatter: isDateField(field)
        ? cell => displayDate(cell.getValue())
        : massFields.includes(field)
          ? cell => displayNumber(cell.getValue(), 3)
          : dimensionFields.includes(field)
            ? cell => displayNumber(cell.getValue(), 2)
            : "plaintext",
      headerFilter: "input",
      ...(field === "EIC_NO_INVOICE" ? {
        cellDblClick: (event, cell) => {
          if (busyRef.current || !cell.getValue()) return;
          const next = { ...filters, invoiceNo: String(cell.getValue()).trim() };
          setFilters(next);
          load(next);
        },
      } : {}),
    }));
    if (selectable) columns.unshift({
      formatter: "rowSelection", titleFormatter: "rowSelection", hozAlign: "center",
      download: false, headerSort: false, frozen: true, width: 45,
    });
    const instance = new Tabulator(tableElement.current, {
      data: result.rows, columns, height: 420, layout: "fitDataFill",
      selectable: selectable ? true : false,
    });
    table.current = instance;
    instance.on("rowSelectionChanged", data => setSelectedCount(data.length));
    return () => {
      table.current = null;
      instance.destroy();
    };
  }, [result, filters]);

  const changeFilter = (field, value) => {
    setFilters({ ...filters, [field]: value });
    setResult(emptyResult);
    setLoadedFilters("");
    setMessage("");
  };

  const changeView = (event, view) => {
    if (busyRef.current) return;
    const next = { ...filters, view };
    setFilters(next);
    load(next);
  };

  const clearFilters = () => {
    const next = { ...defaults, Plant: filters.Plant, view: filters.view };
    setFilters(next);
    load(next);
  };

  const download = () => {
    const instance = table.current;
    if (!instance?.getData("active").length) {
      showError("No coils to download.");
      return;
    }
    const name = filters.view === "intransit" ? "In_Transit" : "Received";
    instance.download("xlsx", `AGSM003_${name}.xlsx`, { sheetName: "Coils" });
  };

  const save = async () => {
    if (busyRef.current || readOnly || filters.view !== "intransit") return;
    if (!filters.invoiceNo.trim()) return showError("Invoice No is required before Save. Double-click an invoice or enter it and click Submit.");
    if (loadedFilters !== JSON.stringify(filters)) return showError("Submit the filters before selecting rows to save");
    const rows = table.current?.getSelectedData() || [];
    if (!rows.length) return showError("Select at least one row to receive");
    if (rows.some(row => String(row.EIC_NO_INVOICE || "").trim() !== filters.invoiceNo.trim())) {
      return showError("Select rows belonging to the Invoice No filter only");
    }
    busyRef.current = true;
    setBusy(true);
    setMessage("");
    try {
      const token = await GetAuthorization();
      const response = await axiosAPI.post("api/agsm003/save", {
        Plant: filters.Plant, invoiceNo: filters.invoiceNo.trim(),
        dt: rows.map(row => ({
          EIC_ID_MESSAGE: String(row.EIC_ID_MESSAGE ?? ""), EIC_ID_COIL: String(row.EIC_ID_COIL ?? ""),
          EIC_NO_INVOICE: String(row.EIC_NO_INVOICE ?? ""), EIC_NO_DELIVERY: String(row.EIC_NO_DELIVERY ?? ""),
        })),
      }, { headers: { Authorization: "Bearer " + token.accessToken } });
      const receipt = readAgricoResponse(response, "The server did not confirm receipt.");
      if (receipt.status !== "Y") throw new Error(receipt.message || "The server did not confirm receipt.");
      if (!mounted.current) return;
      const success = `${receipt.message}. Transaction: ${receipt.transactionNo}. Coils: ${receipt.count}.`;
      setMessage(success);
      setFailed(false);
      alertify.success("Selected material received successfully");
      try {
        await fetchRows(filters);
      } catch (error) {
        showError(success + " " + error.message);
      }
    } catch (error) {
      if (mounted.current) {
        setResult(emptyResult);
        setLoadedFilters("");
        showError(error.message || "Unable to save.");
      }
    } finally {
      busyRef.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  return (
    <MDBox pt={10} pb={3}>
      <Card>
        <AgricoRibbon title="Filters">
          <AgricoRibbonAction title="Clear All" onClick={clearFilters} disabled={busy}>
            <ClearAllIcon />
          </AgricoRibbonAction>
        </AgricoRibbon>
        <MDBox px={2} py={1.5}>
          <Grid container spacing={1.5} alignItems="flex-end">
            <Grid item xs={12} sm={4} md={3}>
              <MDTypography htmlFor="receivingPlant" component="label" variant="caption">Plant *</MDTypography>
              <ReactSelect id="receivingPlant" options={plants}
                value={plants.find(plant => plant.value === filters.Plant) || null}
                isDisabled={busy} onChange={plant => changeFilter("Plant", plant?.value || "")} />
            </Grid>
            <Grid item xs={6} sm={4} md={2.25}>
              <MDInput fullWidth size="small" type="date" label="Invoice Date" InputLabelProps={{ shrink: true }}
                value={filters.invoiceDate} disabled={busy}
                onChange={event => changeFilter("invoiceDate", event.target.value)} />
            </Grid>
            {[["invoiceNo", "Invoice No *"], ["deliveryNo", "Delivery No"], ["coilId", "Coil ID"]].map(([field, label]) => (
              <Grid item xs={6} sm={4} md={1.75} key={field}>
                <MDInput fullWidth size="small" label={label} value={filters[field]} disabled={busy}
                  inputProps={{ maxLength: 10 }} onChange={event => changeFilter(field, event.target.value)} />
              </Grid>
            ))}
            <Grid item xs={12} sm={4} md={1.5}>
              <MDButton color="info" size="small" disabled={busy} onClick={() => load(filters)}>Submit</MDButton>
            </Grid>
          </Grid>
          <MDTypography variant="caption" display="block" mt={0.5}>
            Invoice No is required for Save. Double-click an invoice in the table to filter its rows.
          </MDTypography>
        </MDBox>
      </Card>
      <MDBox mt={5}>
        <Card>
          <AgricoRibbon title={filters.view === "intransit" ? "In-transit Coils" : "Received Coils"}>
            {filters.view === "intransit" && (
              <AgricoRibbonAction title="Save selected rows" onClick={save} disabled={busy || readOnly}>
                <SaveIcon />
              </AgricoRibbonAction>
            )}
            <AgricoRibbonAction title="Download" onClick={download} disabled={busy || !result.rows.length}>
              <DownloadForOfflineIcon />
            </AgricoRibbonAction>
          </AgricoRibbon>
          <MDBox px={2} py={1.5}>
            <Tabs value={filters.view} onChange={changeView} aria-label="Receiving view">
              <Tab value="intransit" label="In-transit" disabled={busy} />
              <Tab value="received" label="Received" disabled={busy} />
            </Tabs>
            <MDBox py={0.5}>
              {filters.view === "intransit" && readOnly && (
                <MDTypography variant="caption" display="block">Read-only access. You can select rows.</MDTypography>
              )}
              {message && <MDTypography variant="body2" role={failed ? "alert" : "status"}
                color={failed ? "error" : "success"}>{message}</MDTypography>}
              <MDTypography variant="caption">
                {busy ? "Loading..." : `${result.rows.length} rows${filters.view === "intransit" ? `; ${selectedCount} selected` : ""}`}
              </MDTypography>
            </MDBox>
            {!busy && !result.rows.length && <MDTypography variant="body2">No coils to display. Submit the filters to refresh.</MDTypography>}
            <div ref={tableElement} />
          </MDBox>
        </Card>
      </MDBox>
    </MDBox>
  );
}
