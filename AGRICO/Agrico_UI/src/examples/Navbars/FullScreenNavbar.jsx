import React, { useId, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import Card from "@mui/material/Card";
import CardActionArea from "@mui/material/CardActionArea";
import Collapse from "@mui/material/Collapse";
import Grid from "@mui/material/Grid";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemButton from "@mui/material/ListItemButton";
import FormatListBulletedIcon from "@mui/icons-material/FormatListBulleted";
import MDBox from "components/MDBox";
import MDTypography from "components/MDTypography";
import DefaultNavbar from "./DefaultNavbar";
import routes, { agricoModules } from "routes";
import "./FullScreenNavigation.css";

export default function FullScreenNavBar({ open: initialOpen }) {
  const { pathname } = useLocation();
  const home = pathname === "/navigate";
  const [open, setOpen] = useState(initialOpen === "true");
  const [expandedModule, setExpandedModule] = useState(null);
  const navId = useId();

  const closeNav = () => {
    setOpen(false);
    setExpandedModule(null);
  };

  if (!open) {
    return home ? null : (
      <button type="button" className="quarter-circle-top-left"
        aria-label="Open Agrico modules" onClick={() => setOpen(true)}>
        <FormatListBulletedIcon fontSize="small" />
      </button>
    );
  }

  return (
    <div className="overlay" style={{ zIndex: 999, width: "100%" }}>
      {!home && (
        <button type="button" className="closebtn" onClick={closeNav} aria-label="Close Agrico modules">
          &times;
        </button>
      )}

      <div className="overlay-content">
        {home && <DefaultNavbar routes={routes} module="" page="" />}
        <nav aria-label="Agrico modules" className="agrico-module-nav">
          <Grid container spacing={{ xs: 2, md: 3 }}>
            {agricoModules.map(({ name, icon, collapse }, index) => {
              const expanded = expandedModule === name;
              const id = navId + "-" + index;
              return (
                <Grid item xs={6} md={3} key={name}>
                  <Card>
                    <CardActionArea
                      id={id}
                      aria-expanded={expanded}
                      aria-controls={id + "-screens"}
                      onClick={() => setExpandedModule(expanded ? null : name)}
                      className="agrico-module-tile"
                    >
                      <MDBox component="span" aria-hidden="true" className="agrico-module-icon">
                        {icon}
                      </MDBox>
                      <MDTypography component="span" variant="h6">{name}</MDTypography>
                    </CardActionArea>
                    <Collapse in={expanded}>
                      <List id={id + "-screens"} aria-labelledby={id} disablePadding className="agrico-module-screens">
                        {collapse.flatMap(group => group.collapse).map(screen => (
                          <ListItem key={screen.route} disablePadding>
                            <ListItemButton component={Link} to={screen.route} target="_blank" rel="noopener noreferrer">
                              {screen.name}
                            </ListItemButton>
                          </ListItem>
                        ))}
                      </List>
                    </Collapse>
                  </Card>
                </Grid>
              );
            })}
          </Grid>
        </nav>
      </div>
    </div>
  );
}
