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
               AND NVL(t.tbp_rbt_10,'N') = 'Y'
               AND t.tbp_batch_proc_no = (
                    SELECT MAX(t1.tbp_batch_proc_no)
                    FROM v_bare_pdo t1
                    WHERE t1.tbp_batch_no = t.tbp_batch_no
                      AND t1.tbp_cd_proc = 'G'
               )
3.
```
