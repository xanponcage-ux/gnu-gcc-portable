# ChatGPT Comments — LDPIS

This file is the shared scratchpad for ChatGPT instructions, runnable commands, one-off scripts, SQL, PowerShell, Git commands, and other code related to the LDPIS project that is **not itself part of the requested application/source-code change**.

## Working rule

- Actual requested LDPIS source changes should be made in the appropriate project files.
- Any extra command/code that the user needs to run manually should be written here.
- Prefer appending a new dated/topic section instead of overwriting older useful instructions.
- Keep commands copy-paste ready and mention where they should be run when relevant.
- Work directly on `main` for this rough GitHub repo unless the user explicitly asks otherwise; do not create extra branches by default.

---

## 2026-10-06 — File created

Use this file for future LDPIS-related runnable instructions and supplementary code.

---

```
Prompt:
implement the following points.
1.Excel upload for Internal Pipe Decision screen(LDLTS010)
2.150 dates should be visible at Internal pipe decision(LDLTS010),Internal Rework(LD0YS001) and 160(LD16S001) Screen.:
use query:SELECT TBP_PROD_DATE
             FROM v_bare_pdo t
             WHERE t.tbp_cd_proc = 'G'
               AND t.tbp_batch_no = b.tbp_batch_no --(main query batch no)
               AND t.tbp_batch_proc_no = (
                    SELECT MAX(t1.tbp_batch_proc_no)
                    FROM v_bare_pdo t1
                    WHERE t1.tbp_batch_no = t.tbp_batch_no
                      AND t1.tbp_cd_proc = 'G'
               )
3.
```

## December 2 — Internal decision upload and 150 production dates

Select the plant, download the BATCH_ID template, and enter one pipe per row (format IDs as Excel Text for leading zeros). Upload looks up HQ batches, lists skipped IDs, and loads eligible rows with PASS for review. Select rows and save normally. The 150 Production Date column uses the latest process G sequence; missing dates stay blank.

Run from CMD:
```cmd
cd /d "D:\Office Work\Striver\gnu-gcc-portable"
git pull --ff-only origin main
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File ".\LDPIS\Apply-LD150-To-Office.ps1" -ChangeSet "2026-12-02-decision" -CheckOnly
```
After checks pass, repeat the last command without -CheckOnly. Restart/rebuild the backend and frontend as usual. This change set is incremental to 2026-12-02.

## December 11 — External coating screens and batch Excel uploads

Receiving displays ASL after Batch ID. External Rework, Final Stage Inspection (130) and External Pipe Decision display the latest 120 production date for the pipe and plant. Missing history leaves the cell blank.

On External Pipe Decision, select a plant and upload the BATCH_ID template (one ID per row, formatted as Excel text). Only EQ pipes load, with PASS for review; saving remains a separate action. Internal decisions use HQ. On both WIP linking tabs use BATCH_NO. Clear Upload discards the preview.

From Windows CMD, on an Office installation with the preceding screen changes:
```cmd
cd /d "D:\Office Work\Striver\gnu-gcc-portable"
git pull --ff-only origin main
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File ".\LDPIS\Apply-LD150-To-Office.ps1" -ChangeSet "2026-12-11-external-coating" -CheckOnly
```
If the check passes, repeat the last command without `-CheckOnly`, then rebuild/restart the projects.
