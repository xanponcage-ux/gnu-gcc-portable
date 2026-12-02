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
1.At 140; Text: inspector,degree of cleanliness,remarks,visual insp
2.At 150: text:base manufacturer,base grade,base batch no,hardner manufacturer,hardner grade,hardner batch no,mix paint ratio,inspector,remarks
3.At 160: text:inspector,remarks
4.Excel upload in : LD14S001 and LD16S001
5.Create Internal WIP Linking/De-Linking LD01S012 exactly like LD01S009
```


## 2026-12-01 — Internal inspection and WIP screen

LD14/15/16 requested text fields accept text and are highlighted. LD14 Degree of Cleanliness is a text grid editor. LD14 and LD16 provide Excel templates with PIPE_NO and optional inspection fields. Fill required form defaults, dates, result and shift before Fill Data. Nonblank uploaded fields override defaults; blanks use defaults. Duplicate/missing pipe IDs and invalid numeric cells are rejected. Unavailable/ineligible pipes are skipped and listed. Use Clear Excel to return to normal filters. Format pipe IDs and batch identifiers as Excel Text to preserve leading zeros.

LD01S012 includes frontend/controller/model/repository/route and registration. Per confirmation, its V_CODES filters and LDPDBA.LDLTB007 call are unchanged from LD01S009; update LD01S012Query.ts manually later. Existing screen authorization uses the new LD01S012 ID, which must be configured in office screen access if not already present.

Run PowerShell commands one at a time:

```powershell
Set-Location "D:\Office Work\Striver\gnu-gcc-portable"
git pull --ff-only origin main
& ".\LDPIS\Apply-LD150-To-Office.ps1" -ChangeSet "2026-12-01" -CheckOnly
& ".\LDPIS\Apply-LD150-To-Office.ps1" -ChangeSet "2026-12-01"
```

Run the final command after preview succeeds. Default OfficeRoot: D:\LDP UAT MAY. Restart the backend after applying new route files.

## 2026-12-02 — Rebuilt against the refreshed office source

Use this change set instead of December 1 for the refreshed office checkout. In CMD:

```cmd
cd /d "D:\Office Work\Striver\gnu-gcc-portable"
git pull --ff-only origin main
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File ".\LDPIS\Apply-LD150-To-Office.ps1" -ChangeSet "2026-12-02" -CheckOnly
```

After the preview passes, repeat the last command without -CheckOnly. Restart the backend for LD01S012.
