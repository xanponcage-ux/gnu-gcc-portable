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


## 2026-12-08 — AGSM003 invoice-lot receiving

Implemented the prompt above for plant 4603.

- AGSM003 has Plant, Invoice Date, Invoice No, Delivery No and Coil ID filters. Initial load shows all unread interface rows for the authorized Agrico plant, ordered by invoice date and message ID.
- Double-click Invoice No in the table to fill that filter and immediately fetch that invoice. Invoice No is mandatory for **Save**, while browsing all pending invoices remains available.
- Select the required rows and click **Save selected rows**. The API validates a single invoice, generates one random ten-digit transaction number for the lot, rechecks and locks the selected unread interface records, inserts their identifiers into `V_RM_RECV_TEMP_AG`, then calls `AGRIDBA.A1AEB002(ls_user, ls_trn_no, LS_OUT_FLAG)` once.
- All inserts and the procedure share the existing authenticated user's database connection, with auto-commit disabled until success. Failed inserts, stale selections and unsuccessful procedure results trigger rollback. `CRT_USER_ID` comes from the authenticated bearer user. The screen displays the result and transaction number, then refreshes pending rows.
- **In-transit** reads `V_INPUT_COIL_INT_AG` with `EIC_READ_FLAG='N'`. **Received** reads `V_INPUT_COIL_AG`, as clarified in chat, with the same search filters. No extra received-status rule has been inferred.
- Existing AGSM003 screen authorization decisions and route guards remain in place. The new read endpoint uses the same bearer middleware. Read-only users cannot select/save; Received has no Save action. AGSM004 retains its existing report. Environment settings, login, project authorization and other screens are unchanged.
- All `V_*` objects are used as existing synonyms. No table or view creation script is supplied.

### Apply only this prompt to the existing office folders — Windows CMD

This is the Agrico equivalent of `LDPIS/Apply-LD150-To-Office.ps1`, using CMD and Node.js. It transfers only the seven source files changed by this prompt; it does not copy the complete project. The transfer itself does not use Git or PowerShell.

First update your rough GitHub checkout to the latest `main`. Then run in **Windows Command Prompt**:

```cmd
cd /d "D:\Office Work\Striver\gnu-gcc-portable"
AGRICO\Apply-AGRINXT-To-Office.cmd check "D:\AGRICO"
AGRICO\Apply-AGRINXT-To-Office.cmd apply "D:\AGRICO"
```

The default change set is `2026-12-08-agsm003`. To specify it explicitly:

```cmd
AGRICO\Apply-AGRINXT-To-Office.cmd check "D:\AGRICO" 2026-12-08-agsm003
AGRICO\Apply-AGRINXT-To-Office.cmd apply "D:\AGRICO" 2026-12-08-agsm003
```

Node.js must be on PATH. The destination must already contain `Agrico_NODE` and `Agrico_UI` with the source supplied for this prompt.

`check` prepares previews in a temporary folder without changing the destination. `apply` repeats all checks, backs up originals, verifies that destination files have not changed, and applies only matching changes. It preserves unrelated edits and existing line endings, skips already-applied changes, and stops on conflicts before writing. If a write fails, it attempts to restore files already written; the printed backup folder remains available. Existing new files with different contents are never overwritten.

After applying:

```cmd
cd /d "D:\AGRICO\Agrico_NODE"
npm run build
cd /d "D:\AGRICO\Agrico_UI"
npm run build
```

### Verification and database check

Passed 17 focused automated checks. Also checked TypeScript types for the new receiving repository and compilation of the changed TypeScript/JSX. Checks cover mocked backend transaction behavior, UI invoice filtering/save/read-only behavior, and transfer preflight/idempotence/conflict/rollback behavior.

A live Oracle integration test and the complete office application builds still need to run in your environment. The implementation treats `LS_OUT_FLAG = 'Y'` or `'Y-<message>'` as success, matching the existing procedure flag convention. Verify this against `A1AEB002`. Application rollback covers work that the procedure has not internally committed; its implementation was not supplied.

For the office check: open AGSM003, double-click an invoice, select a subset and save. Confirm that one ten-digit transaction is used for that subset, the procedure runs once, the success message appears, and the received coils are visible from `V_INPUT_COIL_AG`. Also verify that an account with read-only access still cannot save.


## 2026-12-08 — AGSM003 row selection and Received filter correction

- In-transit uses the same frozen first-column Tabulator row-selection and select-all formatters as the other Agrico screens. Checkboxes are visible for both read-write and read-only users; Save remains disabled and guarded for read-only users. Received is not selectable.
- Received uses `V_INPUT_COIL_AG WHERE EIC_READ_FLAG NOT LIKE 'N' AND EIC_CD_EPA = :Plant`; In-transit and the save-side unread-record validation are unchanged. Oracle `NOT LIKE` excludes NULL flags.
- The existing seven-file bundle is intentionally unchanged. If you have not applied it, apply `2026-12-08-agsm003` first. Then apply the two-file follow-up from Windows CMD after updating the rough checkout to latest main:

```cmd
AGRICO\Apply-AGRINXT-To-Office.cmd check "D:\AGRICO" 2026-12-08-agsm003-selection
AGRICO\Apply-AGRINXT-To-Office.cmd apply "D:\AGRICO" 2026-12-08-agsm003-selection
```

Static checks and forward/repeated patch checks passed; actual browser interaction, full application builds and live Oracle verification remain to be performed in the office environment.
