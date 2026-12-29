import React, { useState } from "react";
// @mui material components
import Grid from "@mui/material/Grid";
import Card from "@mui/material/Card";
// import { FileUpload, FileUploadProps } from "./FileUpload/FileUpload";
// Material Dashboard 2 React components
import MDBox from "components/MDBox";
import MDTypography from "components/MDTypography";
import MDInput from "components/MDInput";
import Preloader from "components/Preloader/Preloader";
import MDButton from "components/MDButton";
import AppBar from "@mui/material/AppBar";
import "./FullScreenNavigation.css";
// Material Dashboard 2 React example components
import DownloadForOfflineIcon from "@mui/icons-material/DownloadForOffline";
import ManageAccountsIcon from "@mui/icons-material/ManageAccounts";
import BalanceIcon from "@mui/icons-material/Balance";
import PrecisionManufacturingIcon from "@mui/icons-material/PrecisionManufacturing";
import FactoryIcon from "@mui/icons-material/Factory";
import AvTimerIcon from "@mui/icons-material/AvTimer";
import InventoryIcon from "@mui/icons-material/Inventory";
import LockClockIcon from '@mui/icons-material/LockClock';
import MuiLink from "@mui/material/Link";
import SettingsApplicationsIcon from '@mui/icons-material/SettingsApplications';
import FormatListBulletedIcon from "@mui/icons-material/FormatListBulleted";
import EventRepeatIcon from "@mui/icons-material/EventRepeat";
import DefaultNavbar from "./DefaultNavbar";

// import ManageHistoryIcon from '@mui/icons-material/ManageHistory';

import routes from "routes";

export default function FullScreenNavBar(props) {
  const [open, setOpen] = useState(props.open === "true");

  const Routs = [
    { link: "#/agsm003", text: "Receive Raw Material", icon: <PrecisionManufacturingIcon fontSize="large" color="info" /> },
    { link: "#/agsm001", text: "Planning", icon: <EventRepeatIcon fontSize="large" color="info" /> },
    { link: "#/agsm002", text: "Plan Confirmation", icon: <AvTimerIcon fontSize="large" color="info" /> },
    { link: "#/agsm004", text: "Inventory Report", icon: <InventoryIcon fontSize="large" color="info" /> },
    { link: "#/agsm005", text: "Production Report", icon: <FactoryIcon fontSize="large" color="info" /> },
  ];

  const closeNav = () => {
    //document.getElementById("myNav").style.width = "0%";
    setOpen(false);
  };

  const openNav = () => {
    setOpen(true);
  };

  return (
    <>
      {open && (
        <div
          id="myNav"
          className="overlay"
          style={{ zIndex: 999, display: "block", width: "100%" }}
        >
          {(open != true || props.open != "true") && (
            <span
              className="closebtn"
              onClick={() => closeNav()}
              style={{ zIndex: 10 }}
            >
              &times;
            </span>
          )}

          <div className="overlay-content">
            {window.location.hash?.includes("/navigate") ? (
              <DefaultNavbar routes={routes} module="" page="" />
            ) : null}
            {/* <a href="#">Planning</a>
            <a href="#">Chartering</a>
            <a href="#">Port Operations</a>
            <a href="#">Post Fixtures</a> */}
            {/* <Grid
              container
              spacing={4}
              style={{ marginTop: "0.5rem" }}
              direction="row"
              justifyContent="center"
              alignItems="center"
            >
              <h1 style={{ margin: "auto", color: "white" }}>AGRINXT MES</h1>
            </Grid> */}
            <Grid
              container
              spacing={{ xs: 1, md: 4 }}
              style={{ width: "100%", maxWidth: "900px", margin: "0.5rem auto" }}
              direction="row"
              justifyContent="center"
              alignItems="center"
            >
              {Routs.map((x, i) => (
                <Grid item xs={6} md={4} key={i}>
                  <MuiLink href={x.link} target="_blank">
                    <Card
                      style={{ maxWidth: "220px", margin: "auto" }}
                      className="onHoverUnderline"
                    >
                      <MDBox px={{ xs: 1, md: 3 }} py={{ xs: 1, md: 3 }}>
                        {x.icon}
                      </MDBox>
                      <MDBox
                        px={{ xs: 1, md: 3 }}
                        py={2}
                        className="onHover"
                        sx={{ fontSize: { xs: "15px", md: "20px" }, overflowWrap: "anywhere" }}
                      >
                        {x.text}
                      </MDBox>
                    </Card>
                  </MuiLink>
                </Grid>
              ))}
            </Grid>
          </div>
        </div>
      )}

      {!open && !window.location.hash?.includes("/navigate") && (
        <div
          className="quarter-circle-top-left"
          onClick={() => openNav()}
          style={{ cursor: "pointer", zIndex: "999", position: "fixed" }}
        >
          <FormatListBulletedIcon
            style={{
              zIndex: 999,
              color: "white",
              margin: "0.5rem",
              fontSize: "large",
            }}
          />
        </div>
      )}
    </>
  );
}
