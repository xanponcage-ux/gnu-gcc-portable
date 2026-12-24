import React, { useEffect } from "react";

// react-router-dom components
import { Link } from "react-router-dom";

// @mui material components
import Card from "@mui/material/Card";

// @mui icons
import FacebookIcon from "@mui/icons-material/Facebook";
import GitHubIcon from "@mui/icons-material/GitHub";
import GoogleIcon from "@mui/icons-material/Google";
import axios from "axios";
// Material Dashboard 2 React components
import MDBox from "components/MDBox";
import MDTypography from "components/MDTypography";
import MDInput from "components/MDInput";
import MDButton from "components/MDButton";
import Grid from "@mui/material/Grid";

import alertify from "alertifyjs";
import "../alertifyjs.css";

import api, { account as axiosAPI, signIn } from "agricoApi";
import logo from "../../assets/img/Tata_White.png";
import agricoLogo from "../../assets/Logo/agricologo.jpg";
import BasicLayout from "layouts/authentication/components/BasicLayout";

import ReactSelect from "components/Select/ReactSelect";
import Preloader from "components/Preloader/Preloader";

import CardMedia from "@mui/material/CardMedia";
import CardContent from "@mui/material/CardContent";
import Typography from "@mui/material/Typography";
import {
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
} from "@mui/material";

export default function LoginPage(props) {
  const [cardAnimaton, setCardAnimation] = React.useState("cardHidden");
  const [loading, setLoading] = React.useState(false);
  const submitting = React.useRef(false);
  const [pin, setPin] = React.useState(Array(6).fill(""));
  const [newPin, setNewPin] = React.useState(Array(6).fill(""));
  const [isNewReq, setIsNewReq] = React.useState(false);
  const [isNewGen, setIsNewGen] = React.useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setCardAnimation(""), 700);
    return () => clearTimeout(timer);
  }, []);

  const finish = () => {
    submitting.current = false;
    setLoading(false);
  };

  const checkDowntime = async () => {
    try {
      const { data } = await api.post("api/users/downTime", {});
      const available = data?.rows?.[0]?.[0];
      if (available == null) throw new Error("Missing availability status");
      window.location.hash = available == 1 ? "/navigate" : "/undermaintenance";
    } catch {
      alertify.error("Signed in, but the availability check failed. Retry the check.");
      setRetryCheck(true);
    }
  };
  const [retryCheck, setRetryCheck] = React.useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting.current) return;
    if (retryCheck) {
      submitting.current = true;
      setLoading(true);
      try { await checkDowntime(); } finally { finish(); }
      return;
    }
    var uName = document.getElementById("adid").value;
    var pWord = document.getElementById("password").value;

    var username = uName.replaceAll(" ", "");
    var password = pWord;

    if (
      !username ||
      !password ||
      username.length == 0 ||
      password.length == 0
    ) {
      alertify.error("Please provide user id, password");
      return;
    }

    if (pin.join("")?.length !== 6) {
      alertify.error("Please provide Passcode");
      return;
    }

    if (isNewReq && newPin.join("")?.length !== 6) {
      alertify.error("Please provide New Passcode");
      return;
    }
    submitting.current = true;
    setLoading(true);
    let paramData = {
      username: username,
      password: password,
      passcode: pin.join(""),
      ...(isNewReq && { newPasscode: newPin.join("") }),
    };
    var t = "21144S3984CEF5c659C44ZCK37299B4208375IG7DC792A30";
    var CryptoJS = require("crypto-js");
    var key = CryptoJS.MD5(t).toString();
    var encrypted = CryptoJS.TripleDES.encrypt(JSON.stringify(paramData), key);
    var base64String = encrypted.toString();
    var data = {
      userDetails: base64String,
    };
    try {
      const result = await signIn(data);
      if (result?.status === true && result.accessToken) {
        await checkDowntime();
      } else if (result?.Err?.startsWith("NP-")) {
        setIsNewReq(true);
      } else {
        setIsNewReq(false);
        setIsNewGen(false);
        setNewPin(Array(6).fill(""));
        setPin(Array(6).fill(""));
        if (result?.status && result.message) alertify.success(result.message);
        else alertify.error(result?.Err || "Unable to sign in.");
      }
    } catch (error) {
      alertify.error(error.response?.data?.message || error.message || "Sign-in failed.");
    } finally {
      finish();
    }
  };

  const handlPinChange = (event, i) => {
    let varPin = [...pin];
    varPin[i] = event.target.value;
    if (
      event.target.value &&
      Number(event.target.value?.toString())?.toString() !== "NaN"
    ) {
      setPin(varPin);
      document.getElementById(`pin${i + 1}`)?.focus();
    } else if (event.target.value?.length === 0) {
      setPin(varPin);
    }
  };
  const handlPinNewChange = (event, i) => {
    let varPin = [...newPin];
    varPin[i] = event.target.value;
    if (
      event.target.value &&
      Number(event.target.value?.toString())?.toString() !== "NaN"
    ) {
      setNewPin(varPin);
      document.getElementById(`npin${i + 1}`)?.focus();
    } else if (event.target.value?.length === 0) {
      setNewPin(varPin);
    }
  };

  const inputfocus = (elmnt, i) => {
    if (elmnt.key === "Delete" || elmnt.key === "Backspace") {
      if (pin[i]?.length === 0 || pin[i]?.length === undefined) {
        document.getElementById(`pin${i - 1}`)?.focus();
      }
    }
  };

  const inputfocusNew = (elmnt, i) => {
    if (elmnt.key === "Delete" || elmnt.key === "Backspace") {
      if (newPin[i]?.length === 0 || newPin[i]?.length === undefined) {
        document.getElementById(`npin${i - 1}`)?.focus();
      }
    }
  };

  const onGenerate = (isForgot, reset) => {
    var uName = document.getElementById("adid").value;
    var pWord = document.getElementById("password").value;

    var username = uName.replaceAll(" ", "");
    var password = pWord;

    if (
      !username ||
      !password ||
      username.length == 0 ||
      password.length == 0
    ) {
      alertify.error("Please provide user id, password");
      return;
    }

    if (isNewGen) {
      if (newPin.join("")?.length !== 6) {
        alertify.error("Please provide New Passcode");
        return;
      }
    }

    if (submitting.current) return;
    submitting.current = true;
    setLoading(true);
    var url = "api/users/genaratePasscode";
    var text = username + ":" + password;
    var t = "21144S3984CEF5c659C44ZCK37299B4208375IG7DC792A30";
    var CryptoJS = require("crypto-js");
    var key = CryptoJS.MD5(t).toString();
    var encrypted = CryptoJS.TripleDES.encrypt(text, key);
    var base64String = encrypted.toString();
    var data = {
      userDetails: base64String,
      isForgot: isForgot,
      ...(reset && { onReset: true }),
      ...(isNewGen && { newPasscode: newPin.join("") }),
    };
    axiosAPI
      .post(url, data)
      .then((response) => {
        finish();
        if (response?.statusText != "" && response?.statusText != "OK") {
          // auto logout if 401 response returned from api
          // logout();
          return Promise.reject(response.statusText);
        } else if (response?.data?.status !== true) {
          if (response?.data?.Err?.slice(0, 3) === "NP-") {
            if (isNewGen) {
              alertify.error(response.data.Err);
            } else {
              setIsNewGen(true);
            }
          } else {
            setIsNewGen(false);
            alertify.error(response.data.Err);
            setNewPin(Array(6).fill(""));
            setPin(Array(6).fill(""));
          }
          return;
        } else if (response?.data?.status === true) {
          setNewPin(Array(6).fill(""));
          setPin(Array(6).fill(""));
          // Forgot already authenticated the user. Wait for the new passcode
          // instead of automatically resubmitting the same credentials.
          setIsNewGen(Boolean(isForgot));
          setIsNewReq(false);
          if (!isForgot) alertify.success(response.data.message);
        } else {
          alertify.error("Something went wrong!");
        }
      })
      .catch((e) => {
        finish();
        alertify.error("Something went wrong!");
      });
  };
  const onResetPassword = () => {
    var uName = document.getElementById("adid").value;

    var username = uName.replaceAll(" ", "");

    if (!username || username.length == 0) {
      alertify.error("Please provide user id");
      return;
    }

    if (submitting.current) return;
    submitting.current = true;
    setLoading(true);
    var url = "api/users/resetPassword";
    var data = {
      id: username,
    };
    axiosAPI
      .post(url, data)
      .then((response) => {
        finish();
        if (response?.statusText != "" && response?.statusText != "OK") {
          // auto logout if 401 response returned from api
          // logout();
          return Promise.reject(response.statusText);
        } else if (response?.data?.status === true) {
          alertify.success(response?.data?.message ?? "Reset requested.");
        } else {
          alertify.error(response?.data?.Err ?? "Something went wrong!");
        }
      })
      .catch((e) => {
        finish();
        alertify.error("Something went wrong!");
      });
  };

  //logoTube
  return (
    <BasicLayout>
      {loading && <Preloader />}
      <Card>
        <MDBox
          variant="gradient"
          bgColor="info"
          borderRadius="lg"
          coloredShadow="info"
          textAlign="center"
          mt={-6}
          p={0.5}
        >
          <Card>
            <CardMedia
              component="img"
              height="194"
              image={agricoLogo}
              sx={{ objectFit: "contain" }}
              alt="Tata Agrico"
            />
            <CardContent>
              <MDTypography
                variant="h4"
                fontWeight="medium"
                color="dark"
                mt={1}
              >
                AGRICO MES
              </MDTypography>
              <MDTypography variant="h6" fontWeight="light" color="dark" mt={1}>
                Please enter your credentials
              </MDTypography>
            </CardContent>
          </Card>
        </MDBox>

        <MDBox pt={4} pb={3} px={3}>
          <MDBox component="form" role="form" onSubmit={handleSubmit}>
            <MDBox mb={2}>
              <MDTypography
                fontWeight="regular"
                fontSize="small"
                textTransform="capitalize"
                variant="h6"
                color={"dark"}
                noWrap
              >
                User Id
              </MDTypography>
              <MDInput type="text" id="adid" fullWidth />
            </MDBox>
            <MDBox mb={2}>
              <MDTypography
                fontWeight="regular"
                fontSize="small"
                textTransform="capitalize"
                variant="h6"
                color={"dark"}
                noWrap
              >
                Password
              </MDTypography>
              <MDInput type="password" id="password" fullWidth />
            </MDBox>
            <MDBox
              sx={{
                display: "flex",
                justifyContent: "space-between",
                marginTop: 1,
              }}
            >
              <MDTypography></MDTypography>
              {/* <MDTypography
                fontWeight="regular"
                fontSize="small"
                textTransform="capitalize"
                variant="a"
                color={"dark"}
                noWrap
                sx={{ cursor: "pointer", color: "deepskyblue" }}
                onClick={onResetPassword}
              >
                Forgot Password
              </MDTypography>*/}
            </MDBox>
            <MDBox>
              <MDTypography
                fontWeight="regular"
                fontSize="small"
                textTransform="capitalize"
                variant="h6"
                color={"dark"}
                noWrap
              >
                Passcode
              </MDTypography>
              <Grid container spacing={1}>
                {pin?.map((x, i) => (
                  <Grid item xs={2} key={i}>
                    <MDInput
                      inputProps={{ maxLength: 1 }}
                      type="password"
                      id={`pin${i}`}
                      value={x ? x.toString() : ""}
                      onChange={(e) => handlPinChange(e, i)}
                      onKeyDown={(e) => inputfocus(e, i)}
                    />
                  </Grid>
                ))}
              </Grid>
              {isNewReq || isNewGen ? (
                <Dialog
                  open={isNewReq || isNewGen}
                  onClose={() => {
                    if (submitting.current) return;
                    setNewPin(Array(6).fill(""));
                    setIsNewGen(false);
                    setIsNewReq(false);
                  }}
                >
                  <DialogTitle>Update Passcode</DialogTitle>
                  <DialogContent>
                    <MDBox>
                      <Grid container spacing={1}>
                        {newPin?.map((x, i) => (
                          <Grid item xs={2} key={i}>
                            <MDInput
                              inputProps={{ maxLength: 1 }}
                              type="password"
                              id={`npin${i}`}
                              value={x ? x.toString() : ""}
                              onChange={(e) => handlPinNewChange(e, i)}
                              onKeyDown={(e) => inputfocusNew(e, i)}
                            />
                          </Grid>
                        ))}
                      </Grid>
                    </MDBox>
                  </DialogContent>
                  <DialogActions>
                    <MDButton
                      onClick={
                        !loading
                          ? () => {
                            setIsNewGen(false);
                            setIsNewReq(false);
                            setNewPin(Array(6).fill(""));
                          }
                          : null
                      }
                    >
                      Close
                    </MDButton>
                    <MDButton
                      variant="gradient"
                      color="info"
                      type="button"
                      disabled={loading}
                      onClick={
                        !loading
                          ? isNewGen
                            ? () => onGenerate(false, true)
                            : handleSubmit
                          : null
                      }
                    >
                      {loading ? "Saving..." : "Save"}
                    </MDButton>
                  </DialogActions>
                </Dialog>
              ) : null}
              <MDBox
                sx={{
                  display: "flex",
                  justifyContent: "space-between",
                  marginTop: 1,
                }}
              >
                <MDTypography
                  fontWeight="regular"
                  fontSize="small"
                  textTransform="capitalize"
                  variant="a"
                  color={"dark"}
                  noWrap
                  sx={{ cursor: "pointer", color: "deepskyblue" }}
                  onClick={() => onGenerate(true)}
                >
                  Forgot Passcode?
                </MDTypography>
                <MDTypography
                  fontWeight="regular"
                  fontSize="small"
                  textTransform="capitalize"
                  variant="a"
                  color={"dark"}
                  noWrap
                  sx={{ cursor: "pointer", color: "deepskyblue" }}
                  onClick={() => onGenerate(false)}
                >
                  Generate Passcode
                </MDTypography>
              </MDBox>
            </MDBox>
            {/* <MDBox>
              <MDTypography
                fontWeight="regular"
                fontSize="small"
                textTransform="capitalize"
                variant="h6"
                color={"dark"}
                noWrap
              >
                Location
              </MDTypography>
              <ReactSelect
                id="plant"
                options={plantList}
                defaultValue={plantList[0]}
                onChange={handlePlantChange}
              />
            </MDBox> */}
            <MDBox mt={4} mb={1}>
              <MDButton
                variant="gradient"
                color="info"
                fullWidth
                type="submit"
                disabled={loading}
              >
                {retryCheck ? "Retry availability check" : "Sign in"}
              </MDButton>
            </MDBox>
          </MDBox>
        </MDBox>
      </Card>
    </BasicLayout>
  );
}
