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

First update your rough GitHub checkout to the latest `main`. The following commands select the original AGSM003 change set.

```cmd
cd /d "D:\Office Work\Striver\gnu-gcc-portable"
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

## 2026-12-16 — FG Planning, AGSM001 and AGSM002

Both screens are under **Planning & Scheduling → Planning**. Give SPC users read-write access (`RL_RW`) to `AGSM001` and administrators read-write access to `AGSM002` through the existing Agrico screen authorization setup. Use plant 4603 in the users' plant access. Read-only permission permits viewing only.

**Plan Upload (AGSM001).** Schedule Date defaults to Oracle `TRUNC(SYSDATE)` and displays as DD-MON-YYYY. Shift defaults to `SUBSTR(F_TATADATE(SYSDATE), 1, 1)`. Use **Download Sample**, fill the `Schedule` worksheet, and use **Upload Schedule** to preview the Excel file. The `Example` worksheet shows how to add blocks. Each block starts with its full dispatch heading in A, followed by the seven material columns from the sample. Include truck size as `(19 MT)`, or the applicable size. The title may include the dispatch date and Day/Night text. Use the shown heading format, for example `Origin to Destination 16-12-2026 (19 MT) (Night)`. The dispatch date in the heading is separate from the Schedule Date filter.

The app checks quantities, full bundles and any provided row totals. It calculates whole kg as rounded Weight per Piece × Quantity. A block's totals row is for presentation. **Save** allocates one `SCH_SEQ.NEXTVAL` per dispatch block and uses `TSA_SEQ` from 1 within the block. The inserted material row count must match the preview count. It stores the full heading in `V_SCHEDULE_AG.TSA_DISPATCH_HEADING` and the parsed route and truck size in `TSA_CUST_ROUTE` and `TSA_TRUCK_SIZE`. New rows enter status `WC`.

**Plan Confirmation (AGSM002).** Displays current Oracle month `WC` plans. Administrators can edit Bundle Size and Quantity. Quantity must be a multiple of Bundle Size and totals recalculate after edits. **Save** stages the complete plan and calls the Oracle procedure. On success the app sets `CN`, approval date/user, the four final quantity/bundle fields, and update date/user. **Delete** sets the plan to `RJ` with update date/user.

### Apply the FG Planning changes in Windows CMD

From the updated rough checkout run both commands, in order. This bundle applies the new Planning files and the two route registration edits to the existing office projects.

```cmd
cd /d "D:\Office Work\Striver\gnu-gcc-portable"
AGRICO\Apply-AGRINXT-To-Office.cmd check "D:\AGRICO" 2026-12-16-fg-planning
AGRICO\Apply-AGRINXT-To-Office.cmd apply "D:\AGRICO" 2026-12-16-fg-planning
```

`2026-12-16-fg-planning` is the default. For the original AGSM003 transfer or its selection follow-up, pass their change-set names explicitly.

### Oracle contract for this change

Use the existing `V_SCHEDULE_AG` synonym and `SCH_SEQ` sequence. Add the agreed `TSA_DISPATCH_HEADING` column to the underlying schedule table. The application allows up to 255 bytes for the heading. Existing rows with a blank heading display a title assembled from route, schedule date and truck size.

The sample confirmation synonym is `V_SCHEDULE_TEMP_AG`. It must be writable in the same session that calls the procedure.

| Staging column | Value and type expected by the app |
| --- | --- |
| `TST_TRANS_NO` | Ten-digit transaction ID as VARCHAR2 |
| `TST_CD_PLANT` | Plant code as VARCHAR2 |
| `TST_SCH_ID` | Schedule ID as NUMBER |
| `TST_SEQ` | Material row sequence as NUMBER |
| `TST_USER_ID` | Authenticated user ID as VARCHAR2 |
| `TST_BUNDLE_SIZE` | Final bundle size as NUMBER |
| `TST_SCH_QNTY` | Final pieces as NUMBER |
| `TST_TOT_BUNDLE` | Final bundle count as NUMBER |
| `TST_TOT_QNTY` | Final weight in kg as NUMBER |

The positional procedure call is:

```sql
AGRIDBA.P_AGR_PLAN_CONFIRM(
  LS_USER IN VARCHAR2,
  LS_TRN_NO IN VARCHAR2,
  LS_SCH_ID IN NUMBER,
  KA_OUT_FLAG OUT VARCHAR2
)
```

Return `Y` or `Y-<message>` for success and `N-<message>` for rejection. The procedure can join the staged material rows to the schedule by plant, schedule ID and sequence. It owns the writes to `YEPA_FG_STOCK` and `V_EPA_LINE_PRODN_AG`. Leave the schedule status and audit updates to Node. The procedure must leave the commit and rollback to the app so the staged work, downstream writes and `CN` update are atomic. Node clears the staged lot on success. These are sample object names and a contract for the DBA to implement.

### Dispatch mail setup

The app triggers the existing Agrico mail transport after the upload commits. Subject Title is editable and the body uses one material table per dispatch block, with totals. Configure the Node process with the approved SMTP sender in `AGRINXT_PLAN_MAIL_FROM`, the To address from the original Dispatch Plan email in `AGRINXT_PLAN_MAIL_TO`, and all 20 original CC addresses in `AGRINXT_PLAN_MAIL_CC`. Use comma-separated addresses. The private CMD config supplied with this change sets the two recipient variables from the supplied mail. From the CMD session used to start the backend, run:

```cmd
call "C:\path\to\Set-Agrico-Plan-Mail.cmd" "approved-sender-address"
```

For a service deployment, set those three variables in the Node service environment and restart it. If email fails after Save, the screen reports both the committed schedule and the mail failure. Use the schedule ID to check the saved plan before attempting another upload.


## 2026-12-18 — Windows HTTPS certificate path

The Agrico backend resolves the Windows default SSL folder as `..\SSL` from the backend root. With the standard layout, `SSL` sits beside `Agrico_NODE`. This resolves the same way for `src` and `dist` startup, including when a service starts in a different working directory.

The SSL folder must contain `wildcorptslnew.key`, `ServerCertificate.crt`, and `ChainCert.crt`. If the files are in another folder, set the Node process or service variable `AGRINXT_SSL_PATH` to that directory. The app resolves a relative override from the backend root. The fallback on Linux is `/etc/ssl`.

Run these commands in Windows CMD from the updated rough checkout to apply just the SSL path change.

```cmd
cd /d "D:\Office Work\Striver\gnu-gcc-portable"
AGRICO\Apply-AGRINXT-To-Office.cmd check "D:\AGRICO" 2026-12-18-ssl-path
AGRICO\Apply-AGRINXT-To-Office.cmd apply "D:\AGRICO" 2026-12-18-ssl-path
```

From the backend folder, verify the deployed SSL files and rebuild before restarting the HTTPS service.

```cmd
cd /d "D:\AGRICO\Agrico_NODE"
dir "..\SSL\wildcorptslnew.key" "..\SSL\ServerCertificate.crt" "..\SSL\ChainCert.crt"
npm run build
```

If the Windows service has `AGRINXT_SSL_PATH` set to the previous directory, clear or update that setting before restarting. The startup account needs read access to the three files.

## 2026-12-23 — AGSM001, AGSM002 and AGSM003 fixes

- The Planning and Receiving APIs return the original error message with Oracle code prefixes and stack lines removed. For example, `ORA-01031: insufficient privileges` displays as `insufficient privileges`.
- AGSM003 displays the receiving procedure's message even when an error response only contains `message`. An empty or unsuccessful `LS_OUT_FLAG` still fails the save. AGSM001 reports an email error alongside the ID of the schedule that was already saved.
- The repositories use `query.executeQuery` for SQL and procedures and `query.executeMany` for bulk writes. Each save keeps its locks, staging, procedure and writes on one authenticated Oracle connection until commit or rollback.
- Filters take less vertical space. The ribbons use the app's blue header and icon actions. Download is available on each AGSM001 preview table, each AGSM002 schedule and both AGSM003 views. AGSM003 exports the rows that match the table filters. Download Sample and Upload Schedule keep the existing Excel upload workflow.

### Apply in Windows CMD

Run from the updated rough checkout. The bundle is based on the Agrico source as of 23 December and builds on the previous FG Planning and AGSM003 selection changes.

```cmd
cd /d "D:\Office Work\Striver\gnu-gcc-portable"
AGRICO\Apply-AGRINXT-To-Office.cmd check "D:\AGRICO" 2026-12-23-agsm001-003-fixes
AGRICO\Apply-AGRINXT-To-Office.cmd apply "D:\AGRICO" 2026-12-23-agsm001-003-fixes
```

The transfer previews matching source edits and backs up the destination files before applying them. Review any reported conflict against your office edits before applying. Build both projects after transfer.
