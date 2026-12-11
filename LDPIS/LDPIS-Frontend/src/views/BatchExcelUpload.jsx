import React, { useRef } from "react";
import MDBox from "components/MDBox";
import MDButton from "components/MDButton";
import MDTypography from "components/MDTypography";

export default function BatchExcelUpload({ help, loading, onUpload, onTemplate, onClear }) {
  const input = useRef(null);
  const clear = () => {
    input.current.value = "";
    onClear();
  };
  return (
    <MDBox>
      <MDTypography variant="body2">{help}</MDTypography>
      <MDBox display="flex" alignItems="center" flexWrap="wrap" gap={1}>
        <input ref={input} type="file" accept=".xlsx,.xls" aria-label="Upload batch Excel"
          disabled={loading} onChange={onUpload} />
        <MDButton type="button" size="small" color="info" onClick={onTemplate}>Download Template</MDButton>
        <MDButton type="button" size="small" color="secondary" disabled={loading} onClick={clear}>Clear Upload</MDButton>
      </MDBox>
    </MDBox>
  );
}
