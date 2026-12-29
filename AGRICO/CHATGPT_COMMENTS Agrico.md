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
1.Agrico
    1.Modules :	Planning & Scheduling	1.Receive Raw Material (AGSM003)
                                        2.Plan Upload(AGSM001)-rename to "Planning"
                Operations & Dispatch	1.Plan Confirmation(AGSM002)
                Reports	                1.Inventory Report(AGSM004)
                                        2.Production Report(AGSM005)
                                        3.Dispatch Report(AGSM006)
                                        4.Consumption Report(AGSM007)
                Common	                1.Master Screen(AGSM008)
                                        2.Interface Data Enquiry(AGSM009)

In Receive raw material screen  following changes:
1.Make the table columns as per the given excel,delete columns ,rearrange columns and rename columns , and add columns :  also add EIC_DT_LOADING = RECEIVING DATE
2.Received status will be VF
3.for Status Desc,Material Desc,Plant Name you just put alias in main select query and then use that in column def (I will add the required query manually- )
In Plan Upload screen , following changes:
1.
On save button insert data into AGRIDBA.T_SCHEDULE_TEMP_AG and AGRIDBA.T_SCHEDULE_CONS_TEMP_AG.

On successful insertion for all the information displayed , call the procedure - A1AEB003


AGRIDBA.T_SCHEDULE_TEMP_AG
Column Name	ID	Pk	Null?	Data Type	Default	Histogram	Encryption Alg	Salt

TST_TIMESTAMP	1		N	VARCHAR2 (26 Byte)		No
TST_CD_PLANT	2		Y	VARCHAR2 (4 Byte)		No
TST_SCH_DT	3		Y	DATE		No
TST_SHIFT	4		Y	VARCHAR2 (1 Byte)		No
TST_SCH_ID	5		Y	NUMBER (10)		No
TST_NO_MATNR	6		Y	VARCHAR2 (18 Byte)		No
TST_MATNR_DESC	7		Y	VARCHAR2 (40 Byte)		No
TST_SEQ	8		Y	NUMBER (4)		No
TST_WT_PP	9		Y	NUMBER (13,3)		No
TST_BUNDLE_SIZE	10		Y	NUMBER (13,3)		No
TST_SCH_QNTY	11		Y	NUMBER (13,3)		No
TST_TOT_BUNDLE	12		Y	NUMBER (13,3)		No
TST_TOT_QNTY	13		Y	NUMBER (13,3)		No
TST_CD_STATUS	14		Y	VARCHAR2 (2 Byte)		No
TST_CUST_ROUTE	15		Y	VARCHAR2 (60 Byte)		No
TST_TRUCK_SIZE	16		Y	NUMBER (6,2)		No
TST_CRT_DT	17		Y	DATE		No
TST_CRT_BY	18		Y	VARCHAR2 (10 Byte)		No
TST_SCH_APPR_DT	19		Y	DATE		No
TST_SCH_APPR_BY	20		Y	VARCHAR2 (10 Byte)		No
TST_FINAL_BUNDLE_SIZE	21		Y	NUMBER (13,3)		No
TST_FINAL_SCH_QNTY	22		Y	NUMBER (13,3)		No
TST_FINAL_TOT_BUNDLE	23		Y	NUMBER (13,3)		No
TST_FINAL_TOT_QNTY	24		Y	NUMBER (13,3)		No
TST_UPD_DT	25		Y	DATE		No
TST_UPD_BY	26		Y	VARCHAR2 (10 Byte)		No
TST_SHIFT_DN	27		Y	VARCHAR2 (1 Byte)		No
TST_SCH_USER_DT	28		Y	DATE		No

AGRIDBA.T_SCHEDULE_CONS_TEMP_AG

Column Name	ID	Pk	Null?	Data Type	Default	Histogram	Encryption Alg	Salt

TCT_TIMESTAMP	1		N	VARCHAR2 (26 Byte)		No
TCT_CD_PLANT	2		Y	VARCHAR2 (4 Byte)		No
TCT_SCH_ID	3		Y	NUMBER (10)		No
TCT_RM_NO_MATNR	4		Y	VARCHAR2 (18 Byte)		No
TCT_SEQ_NO	5		Y	NUMBER (4)		No
TCT_RM_QTY	6		Y	NUMBER (13,3)		No
TCT_USER	7		Y	VARCHAR2 (10 Byte)		No
TCT_RM_SEQ_NO	8		Y	NUMBER (4)		No


Give these as separate fields in one row (in excel example update the format)
Origin to Destination 29-12-2026 (19 MT) (Night)

TST_CUST_ROUTE : Origin to Destination
TST_TRUCK_SIZE: 19 MT
TST_SHIFT_DN: N   (only D or N allowed so for NIght we send N )
TST_SCH_USER_DT: 29-12-2026

SCH_SEQ


LOgic : user in excel uploads FG material and details and corresponding weight needed(TOTAL WEIGHT IN KG) :  SO this is what is to be made so we need to assign the corresponding RM Material.So for example out of 10 given material
numbers we select material numbers in sequence until we have got RM amount equal to TOTAL WEIGHT IN KG . Now we have some rules if suppose the RM mat has tonnage enought to satisfythe FG weight then we will not allow user to choose further.
Also you need to keep track of tonnage of RM mat already alloted as from the same lot of received RM mat for each row of uploaded FG mat we select the RM .So we need to reconcile.

We fetch distinct material number from the AGSM003 recieved coils table and also show correspnding  Mat desc  (same as in other ttsm screens ) and the total recieved coils weight sum (EIC_MS_PIECE_ACTL).
Also after the excel upload in each row we give a button for RM material selection ,When button is pressed  show a dialog showing the RM material table with three columns  as told before and on more for user to give sequence.
THe RM material will be selected in sequential manner ,so give a column so user can select in sequence.

AGRIDBA.T_SCHEDULE_TEMP_AG : table to fill the fg details uploaded by user.

AGRIDBA.T_SCHEDULE_CONS_TEMP_AG : table to fill the FG-RM mapping selected by user in screen  :TCT_SCH_ID & TCT_SEQ_NO will identify each of the FG row (one TCT_SCH_ID for one session of "upload excel" taken using SCH_SEQ sequecne created in DB(same to be implemented for T_SCHEDULE_TEMP_AG table) , for all the tables in excelwe willhave one sch id , different rows across different tables will be identified using seq no in sequential manner suppose tablA 3 rows and table B 4 rows then table B 2nd row will have seq :5)
                                  Now this table is to stor mapping. SO corresponding RM Seq no(TCT_RM_SEQ_NO) and RM material(TCT_RM_NO_MATNR) and RM qty(TCT_RM_QTY) allotted selected in dialog  will be stored in this table.
```

## 2026-12-29 — Planning, receiving, and office transfer

Run these commands in Windows Command Prompt from the root of the rough GitHub checkout. The office folders under `D:\AGRICO` should already have the December 24 application updates.

```cmd
git pull --ff-only origin main
AGRICO\Apply-AGRINXT-To-Office.cmd check "D:\AGRICO" 2026-12-29-agrico-planning
AGRICO\Apply-AGRINXT-To-Office.cmd apply "D:\AGRICO" 2026-12-29-agrico-planning
```

Check previews the source patches. Apply repeats preflight, backs up the original files, and updates the two office working folders. If check reports a conflict, compare the reported file with the office copy before proceeding.

- **Planning (AGSM001).** Download the updated sample. Each block starts with Route, Truck Size (MT), Day/Night (`D` or `N`), and Dispatch Date. Use the RM button per FG row. The workbook supplies the required weight in whole kilograms. Each allocation reduces stock available to later FG rows, including across dispatch blocks and sheets. `TCT_RM_QTY` stores metric tonnes to three decimals.
- **Oracle save.** One `SCH_SEQ` ID and timestamp cover both staging tables. The API calls `AGRIDBA.A1AEB003(plant, scheduleId, LS_OUT_FLAG)` after both inserts. It uses the existing `Y` or `Y-<message>` success convention and sends the dispatch email after commit. A live Oracle test is needed to verify the procedure's publication and stock reservation behavior.
- **Receive Raw Material (AGSM003).** The grid and download follow the supplied column order. Received lists `VF` records. Fill in the `STATUS_DESC`, `MATERIAL_DESC`, and `PLANT_NAME` SQL expressions in `AGSM003ReceivingQuery.ts` when those lookups are ready.
- **Navigation.** Plan Confirmation is under Operations & Dispatch. Inventory and Production use AGSM004 and AGSM005 for screen authorization. AGSM006–AGSM009 are placeholders.

## 2026-12-29 — Dashboard, Planning and Receiving review fixes

From the rough GitHub checkout in Windows Command Prompt, pull main and run the checks before applying the office changes. This change set includes the earlier Planning update and also works on an office copy that already has it.

```cmd
git pull --ff-only origin main
AGRICO\Apply-AGRINXT-To-Office.cmd check "D:\AGRICO" 2026-12-29-agrico-review
AGRICO\Apply-AGRINXT-To-Office.cmd apply "D:\AGRICO" 2026-12-29-agrico-review
```

- The dashboard opens with four module tiles in order. Open a tile to see its screens.
- In Planning, the upload notice counts truck plans first and FG material rows second. The delete icon crosses out a row and releases its RM allocation. Use the undo icon to restore the row. Totals, Excel exports and Save use included rows. Every included FG row must be fully allocated before Save.
- Receiving uses `V_CODES_AG` for status descriptions, `V_MAKT` for material descriptions and `V_EPA_PROC_LINE_AG` for plant names. Planning also uses `V_MAKT` for its RM lookup.
