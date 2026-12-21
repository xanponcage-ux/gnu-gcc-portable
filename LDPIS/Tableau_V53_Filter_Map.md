# LDP dashboard filter checks

Open **LDP_Tableau_V52_Filtered_Stock.twb** first. Both dashboards use the same seven single-select parameters. Compare **LDP_Tableau_V53_Native_Joins_Trial.twb** against that workbook with the same credentials, filter selections and reporting period. Neither file needs a new Oracle object.

## What each selection does

| Control | Parameter | Oracle input | Value source and rule |
|---|---|---|---|
| Mill | 1 | `:MILL_VALUE` | 1 or 2. Match `ENC_ODIA` and `ENC_IDIA` together. The source has 19 pairs for Mill 1 and 17 for Mill 2. |
| Order Type | 2 | `:AURT` | `ENC_ORDER_TYPE` |
| Vertical | 3 | `:SEGEMENT` | `ENC_SEGMENT` |
| Customer | 4 | `:CUSTNAME` | `ENC_CUST_NAME` |
| Region | 5 | `:ZONES` | `ENC_ZONE` |
| Freight Indicator | 6 | `:IND_FRT` | `ENC_FRT_IND` |
| SO/DEL Block | 7 | `:IND` | OPEN requires both `ENC_BILING_BLOCK` and `ENC_DELV_BLOCK` to be null. BLOCKED accepts either or both populated. |

The five database lists use one independent query on `V_END_CUST_ORD_EPA` for plant `0780`. It supplies the fields in the table and an explicit `(All)` option. The lists are populated when opening the workbook. They do not cascade with other selections. Spaces at either end of a list value are removed in the list and in the matching predicate. Null and space-only values use `(Blank)`. The bind names retain the spelling in the original SQL.

Each `(All)` removes that criterion. With all seven cleared, the SQL preserves the original unfiltered population. With any selection active, the same order line must meet all selected conditions at plant `0780`. The order key includes plant, order number and item. Production excludes zero or missing order and item identifiers under active filters. A shared material alone cannot qualify production for a customer. Clearing all filters restores unassigned stock.

## What changed

- Both versions derive from V51 and the complete [Tableau query.txt](Tableau%20query.txt) at Git blob `63bfa0c854769d169cf936397aa69b6e56670735`. The [V52 SQL](Tableau_V52_Filtered_Sections.sql) contains ten sections with Oracle binds for direct comparison. Run sections separately. All 30 embedded V52 definitions were checked against that file after Tableau parameter substitution and escaping.
- V51 read the raw production view directly in 60 linked and 24 unlinked stock subqueries. V52 and V53 use filtered production for the stock summary and breakdowns. Order groups, material memberships and status history are reduced to one row per corresponding key before joining. Independent age flags retain the source treatment of multiple qualifying transitions.
- V53 changes four worksheets. Both freight worksheets now use an inner join in Tableau between `V_END_CUST_ORD_EPA` and `V_LDP_ORDER_PROG` on plant, order and item. The **Include order** calculated field applies the seven selections, active status and rolling 365-day rule. The FG and WIP columns use `EOP_FG_QTY` and `EOP_WIP_QTY` respectively. A vertical with no matching order can disappear from the native view. V52 retains the fixed rows.
- Both Pending DO worksheets in V53 use a Tableau left join from `MV_PENDING_DO` to a grouped order-zone lookup. The lookup keeps order number and item unique and uses the same seven selections. The **Include pending** calculation keeps unmatched rows only when all controls are clear. Conflicting zones appear under Other / unknown. The result is the sum of `PENDING_DO / 1000`.
- The remaining worksheets retain V52 SQL. OSP targets from `V_CODES` stay fixed. The source uses `NOV-26` for the breakdown targets and a separate rolling target for the summary. The blank division potential-high-age calculation adds 60 MT after rounding when a sum exists. Its high-age test uses more than 60 days. These existing business rules were preserved.

## Live comparison

1. In V52 clear all seven controls and compare both dashboards with V51 at the same point in time. Check linked stock by vertical and zone, unlinked division totals, the stock pie, and the blank MTD values under column 2.
2. Select one customer and region that exist together. Confirm that a batch with no matching order drops out even if it shares a material with that customer. Reset all controls and check that it returns. Test a customer and region with no overlap. Fixed planning targets may still display.
3. Compare V52 and V53 for the same customer, both mills, a blank freight value and the two block options. Check the Pending DO pie against its quantity table, including unknown zones. Test after switching dashboard tabs.
4. In Tableau Desktop use **Help → Settings and Performance → Start Performance Recording**. Open the same dashboard, apply the same filter, then stop the recording. Compare elapsed time and the slowest Executing Query events for the same steps. The trial has no measured live speedup yet.

## Read-only Oracle checks

Run these before treating the native freight comparison as definitive. Multiple order rows for a key can multiply progress quantities in a physical join. The first query should return no rows for a unique active order key.

```sql
SELECT ENC_CD_EPA, ENC_ID_ORDER, ENC_NO_ITEM, COUNT(*) AS ORDER_ROWS
FROM V_END_CUST_ORD_EPA
WHERE ENC_CD_EPA = '0780'
  AND ENC_ST_ORDER = 'A'
  AND ENC_DT_ORD_CREATE > SYSDATE - 365
GROUP BY ENC_CD_EPA, ENC_ID_ORDER, ENC_NO_ITEM
HAVING COUNT(*) > 1;
```

The Pending DO query provided in V51 uses order and item only. Check for order/item pairs shared across plants. A returned pair needs a plant key or a confirmed single-plant materialized view before its attribution can be verified.

```sql
SELECT e.ENC_ID_ORDER, e.ENC_NO_ITEM, COUNT(DISTINCT e.ENC_CD_EPA) AS PLANTS
FROM V_END_CUST_ORD_EPA e
WHERE EXISTS (
    SELECT 1 FROM LDPDBA.MV_PENDING_DO p
    WHERE p.EOP_ID_ORDER = e.ENC_ID_ORDER AND p.EOP_NO_ITEM = e.ENC_NO_ITEM
)
GROUP BY e.ENC_ID_ORDER, e.ENC_NO_ITEM
HAVING COUNT(DISTINCT e.ENC_CD_EPA) > 1
   AND MAX(CASE WHEN e.ENC_CD_EPA = '0780' THEN 1 ELSE 0 END) = 1;
```

Local validation used synthetic records with Oracle functions emulated in SQLite and Tableau expressions translated for comparison. Oracle permissions, live execution plans, native type inference and Tableau Desktop rendering require verification in the target environment.
