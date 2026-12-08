import React, { useEffect, useRef, useState } from "react";
import Grid from "@mui/material/Grid";
import Card from "@mui/material/Card";
import Tabs from "@mui/material/Tabs";
import Tab from "@mui/material/Tab";
import MDBox from "components/MDBox";
import MDTypography from "components/MDTypography";
import MDInput from "components/MDInput";
import MDButton from "components/MDButton";
import ReactSelect from "components/Select/ReactSelect";
import { TabulatorFull as Tabulator } from "tabulator-tables";
import alertify from "alertifyjs";
import axiosAPI from "../../axiosAPI";
import { GetAuthorization } from "../../utils";

const emptyResult = { columns: [], rows: [] };
const fieldTitles = {
  EIC_ID_MESSAGE: "Message ID", EIC_ID_COIL: "Coil ID",
  EIC_NO_INVOICE: "Invoice No", EIC_DT_INVOICE: "Invoice Date",
  EIC_NO_DELIVERY: "Delivery No", EIC_CD_EPA: "Plant",
  EIC_READ_FLAG: "Read Flag", EIC_CD_STATUS: "Status",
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
    alertify.error("Please check the message on the receiving screen");
  };

  const fetchRows = async (next) => {
    setResult(emptyResult);
    setLoadedFilters("");
    const token = await GetAuthorization();
    const response = await axiosAPI.post("api/agsm003/getReceivingCoils", next, {
      headers: { Authorization: "Bearer " + token.accessToken },
    });
    if (mounted.current) {
      setResult(response.data);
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
      showError(error.response?.data?.message || "Unable to fetch coils. Please retry.");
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
    const fields = [...new Set([
      ...Object.keys(fieldTitles).filter(field => result.columns.includes(field)),
      ...result.columns,
    ])];
    const columns = fields.map(field => ({
      field, title: fieldTitles[field] || field, formatter: "plaintext", headerFilter: "input",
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
      if (response.data.status !== "Y") throw new Error("The server did not confirm receipt");
      if (!mounted.current) return;
      const receipt = response.data;
      const success = `${receipt.message}. Transaction: ${receipt.transactionNo}. Coils: ${receipt.count}.`;
      setMessage(success);
      setFailed(false);
      alertify.success("Selected material received successfully");
      try {
        await fetchRows(filters);
      } catch {
        setMessage(success + " Click Submit to refresh the list.");
      }
    } catch (error) {
      if (mounted.current) {
        setResult(emptyResult);
        setLoadedFilters("");
        showError((error.response?.data?.message || error.message || "Unable to save") + ". Refresh the list before retrying.");
      }
    } finally {
      busyRef.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  return (
    <MDBox pt={10} pb={3}>
      <Grid container spacing={4}>
        <Grid item xs={12}>
          <Card>
            <MDBox px={3} py={3}>
              <MDTypography variant="h6" mb={2}>Receiving filters</MDTypography>
              <Grid container spacing={2} alignItems="center">
                <Grid item xs={12} md={3}>
                  <MDTypography variant="caption">Plant *</MDTypography>
                  <ReactSelect id="receivingPlant" options={plants}
                    value={plants.find(plant => plant.value === filters.Plant) || null}
                    isDisabled={busy} onChange={plant => changeFilter("Plant", plant?.value || "")} />
                </Grid>
                <Grid item xs={12} md={2}>
                  <MDInput fullWidth type="date" label="Invoice Date" InputLabelProps={{ shrink: true }}
                    value={filters.invoiceDate} disabled={busy}
                    onChange={event => changeFilter("invoiceDate", event.target.value)} />
                </Grid>
                {[ ["invoiceNo", "Invoice No *"], ["deliveryNo", "Delivery No"], ["coilId", "Coil ID"] ].map(([field, label]) => (
                  <Grid item xs={12} md={2} key={field}>
                    <MDInput fullWidth label={label} value={filters[field]} disabled={busy}
                      inputProps={{ maxLength: 10 }} onChange={event => changeFilter(field, event.target.value)} />
                  </Grid>
                ))}
                <Grid item xs={12}>
                  <MDButton color="info" size="small" disabled={busy} onClick={() => load(filters)}>Submit</MDButton>{" "}
                  <MDButton color="secondary" size="small" disabled={busy} onClick={() => {
                    const next = { ...defaults, Plant: filters.Plant, view: filters.view };
                    setFilters(next);
                    load(next);
                  }}>Clear filters</MDButton>
                </Grid>
              </Grid>
              <MDTypography variant="caption">Invoice No is required for Save. Double-click an invoice in the table to filter its rows.</MDTypography>
            </MDBox>
          </Card>
        </Grid>
        <Grid item xs={12}>
          <Card>
            <MDBox px={3} py={2}>
              <Tabs value={filters.view} onChange={changeView} aria-label="Receiving view">
                <Tab value="intransit" label="In-transit" disabled={busy} />
                <Tab value="received" label="Received" disabled={busy} />
              </Tabs>
              <MDBox py={2}>
                {filters.view === "intransit" && (
                  <MDButton color="info" size="small" onClick={save} disabled={busy || readOnly}>
                    Save selected rows
                  </MDButton>
                )}
                {filters.view === "intransit" && readOnly && (
                  <MDTypography variant="caption" display="block">Read-only access: you can select rows, but cannot save.</MDTypography>
                )}
                <MDTypography variant="body2" role="status" color={failed ? "error" : "success"}>{message}</MDTypography>
                <MDTypography variant="caption">
                  {busy ? "Loading..." : `${result.rows.length} rows; ${selectedCount} selected`}
                </MDTypography>
              </MDBox>
              {!busy && !result.rows.length && <MDTypography variant="body2">No coils to display. Submit the filters to refresh.</MDTypography>}
              <div ref={tableElement} />
            </MDBox>
          </Card>
        </Grid>
      </Grid>
    </MDBox>
  );
}
