# ChatGPT Comments — Agrico

This file is the shared scratchpad for ChatGPT instructions, runnable commands, one-off scripts, SQL, Windows CMD, Git commands, and other code related to the Agrico project that is **not itself part of the requested application/source-code change**.

## Working rule

- Actual requested Agrico source changes should be made in the appropriate project files.
- Any extra command/code that the user needs to run manually should be written here.
- Prefer appending a new dated/topic section instead of overwriting older useful instructions.
- Keep commands copy-paste ready and mention where they should be run when relevant.
- Work directly on `main` for this rough GitHub repo unless the user explicitly asks otherwise; do not create extra branches by default.

---

## 2026-10-06 — File created

Use this file for future Agrico-related runnable instructions and supplementary code.

---

```
Prompt:

We are starting a new project AGRINXT for agrico plant (4603).
Implement following:
1.in screen AGSM003 , ensure the screen and backend is as follows:

Screen Filter:

Plant , Invoice Dt , Invoice No , Delivary no , Coil ID


Screen Display:

· Show the data from table - V_INPUT_COIL_INT_AG


Query would be

SELECT * FROM V_INPUT_COIL_INT_AG

WHERE EIC_READ_FLAG='N'

ORDER BY EIC_DT_INVOICE , EIC_ID_MESSAGE


· Invoice no Input is mandatory

· Function should be like , display all data from query. If user double clicks on the invoice no field from display , that particular invoice no should get set in “Invoice No” filter condition and fetch query of table should run again with this filter.

· User will select the record and press save button -> genrate a random 10 digit transaction number for this selected lot save .

· Data should get inserted in temp table- V_RM_RECV_TEMP_AG and on successful insertion call procedure - AGRIDBA.A1AEB002
->(CREATE OR REPLACE PROCEDURE AGRIDBA.A1AEB002(ls_user varchar2, ls_trn_no varchar2, LS_OUT_FLAG OUT VARCHAR2 ) AS)
· On successful , message should get displayed in screen

· From this screen , intransit and received coils data should get displayed
V_RM_RECV_TEMP_AG (AGRIDBA.T_RM_RECV_TEMP_AG )
Column Name	ID	Pk	Null?	Data Type	Default	Histogram	Encryption Alg	Salt

CRT_ID_MESSAGE	1		Y	VARCHAR2 (30 Byte)		No
CRT_ID_COIL	2		Y	VARCHAR2 (10 Byte)		No
CRT_INV_NO	3		Y	VARCHAR2 (10 Byte)		No
CRT_DELV_NO	4		Y	VARCHAR2 (10 Byte)		No
CRT_USER_ID	5		Y	VARCHAR2 (10 Byte)		No
CRT_TRANS_NO	6		Y	VARCHAR2 (10 Byte)		No
```
