import DashboardIcon from "@mui/icons-material/Dashboard";
import DescriptionIcon from "@mui/icons-material/Description";
import LocalShippingIcon from "@mui/icons-material/LocalShipping";
import SettingsIcon from "@mui/icons-material/Settings";
import LoginPage from "views/LoginPage/LoginPage";
import NotAvailable from "views/LoginPage/NotAvailable";
import AGSM001 from "views/Planning/AGSM001";
import AGSM002 from "views/Planning/AGSM002";
import AGSM003 from "views/Planning/AGSM003";
import AGSM004 from "views/Reports/AGSM004";
import AGSM005 from "views/Reports/AGSM005";
import AgricoPendingScreen from "views/CommonModule/AgricoPendingScreen";
import FullScreenNavBar from "examples/Navbars/FullScreenNavbar";
import PasswordReset from "views/LoginPage/passwordReset";
import QueryPage from "views/CommonModule/QueryPage";
export const agricoModules = [
  {
    name: "Planning & Scheduling", icon: <DashboardIcon />, columns: 1, rowsPerColumn: 2,
    collapse: [{
      name: "Planning", collapse: [
        { name: "Receive Raw Material", route: "/agsm003", component: <AGSM003 /> },
        { name: "Planning", route: "/agsm001", component: <AGSM001 /> },
      ]
    }],
  },
  {
    name: "Operations & Dispatch", icon: <LocalShippingIcon />, columns: 1, rowsPerColumn: 1,
    collapse: [{
      name: "Operations", collapse: [
        { name: "Plan Confirmation", route: "/agsm002", component: <AGSM002 /> },
      ]
    }],
  },
  {
    name: "Reports", icon: <DescriptionIcon />, columns: 1, rowsPerColumn: 4,
    collapse: [{
      name: "Pages", collapse: [
        { name: "Inventory Report", route: "/agsm004", component: <AGSM004 /> },
        { name: "Production Report", route: "/agsm005", component: <AGSM005 /> },
        {
          name: "Dispatch Report", route: "/agsm006",
          component: <AgricoPendingScreen screenId="AGSM006" module="Reports" page="Dispatch Report" />,
        },
        {
          name: "Consumption Report", route: "/agsm007",
          component: <AgricoPendingScreen screenId="AGSM007" module="Reports" page="Consumption Report" />,
        },
      ]
    }],
  },
  {
    name: "Common", icon: <SettingsIcon />, columns: 1, rowsPerColumn: 2,
    collapse: [{
      name: "Pages", collapse: [
        {
          name: "Master Screen", route: "/agsm008",
          component: <AgricoPendingScreen screenId="AGSM008" module="Common" page="Master Screen" />,
        },
        {
          name: "Interface Data Enquiry", route: "/agsm009",
          component: <AgricoPendingScreen screenId="AGSM009" module="Common" page="Interface Data Enquiry" />,
        },
      ]
    }],
  },
];

const routes = [
  ...agricoModules,
  {
    name: "User",
    icon: <DashboardIcon />,
    columns: 1,
    rowsPerColumn: 2,
    collapse: [
      {
        name: "account",
        collapse: [
          {
            name: "Log In",
            route: "/signin",
            component: <LoginPage />,
          },
          {
            name: "Reset Password",
            route: "/resetPassword/:id",
            component: <PasswordReset />,
          },
          {
            name: "Under Maintenance",
            route: "/undermaintenance",
            component: <NotAvailable />,
          },
          {
            name: "FullscreenNav",
            route: "/navigate",
            component: <FullScreenNavBar open="true" />,
          },
          {
            name: "querypage",
            route: "/querypage",
            component: <QueryPage />,
          },
        ],
      },
    ],
  },
];

export default routes;
