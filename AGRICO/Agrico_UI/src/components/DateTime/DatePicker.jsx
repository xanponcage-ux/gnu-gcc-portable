import * as React from "react";
import { AdapterDateFns } from "@mui/x-date-pickers/AdapterDateFns";
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";
import { MobileDatePicker } from "@mui/x-date-pickers/MobileDatePicker";

export default function ResponsiveDatePickers(props) {

  return (
    <LocalizationProvider dateAdapter={AdapterDateFns}>
      <MobileDatePicker
        label={props.label}
        format={props.type == "MM" ? "dd-MM-yyyy" : "dd-MMM-yyyy"}
        value={props?.value ?? null}
        onChange={props?.onChange}
        slotProps={{ textField: { id: props.id } }}
        closeOnSelect
      />
    </LocalizationProvider>
  );
}
