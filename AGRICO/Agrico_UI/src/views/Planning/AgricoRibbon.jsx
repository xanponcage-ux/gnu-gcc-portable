import React from "react";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import MDBox from "components/MDBox";
import MDTypography from "components/MDTypography";

export default function AgricoRibbon({ title, children }) {
  return (
    <MDBox
      mx={2}
      mt={-3}
      py={0.25}
      px={2}
      variant="gradient"
      bgColor="info"
      borderRadius="lg"
      coloredShadow="info"
      display="flex"
      alignItems="center"
      justifyContent="space-between"
      gap={1}
      minHeight={36}
    >
      <MDTypography variant="h6" color="white">{title}</MDTypography>
      {children && (
        <MDBox display="flex" alignItems="center" role="group" aria-label={title + " actions"}>
          {children}
        </MDBox>
      )}
    </MDBox>
  );
}

export function AgricoRibbonAction({ title, onClick, disabled, children }) {
  return (
    <Tooltip title={title} arrow>
      <span>
        <IconButton aria-label={title} type="button" size="small" sx={{ color: "white" }}
          onClick={onClick} disabled={disabled}>
          {children}
        </IconButton>
      </span>
    </Tooltip>
  );
}
