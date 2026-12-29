import React, { useEffect, useState } from "react";
import MDBox from "components/MDBox";
import MDTypography from "components/MDTypography";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DefaultNavbar from "examples/Navbars/DefaultNavbar";
import { screenAccess } from "agricoApi";
import routes from "routes";

export default function AgricoPendingScreen({ screenId, module, page }) {
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    setMessage("");
    screenAccess(screenId).then(access => {
      if (active) {
        setMessage(access.PS_AUTH_DML === "Y"
          ? `${page} is awaiting implementation.`
          : "You do not have access to this screen.");
      }
    }).catch(error => {
      if (active) setMessage(error.message);
    });
    return () => { active = false; };
  }, [screenId, page]);

  return (
    <DashboardLayout>
      <DefaultNavbar routes={routes} module={module} page={page} />
      <MDBox pt={10} px={2}>
        <MDTypography role="status" variant="body2">{message || "Checking access…"}</MDTypography>
      </MDBox>
    </DashboardLayout>
  );
}
