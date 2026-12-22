WITH filter_args AS (
    SELECT
        NULLIF(TO_NCHAR(:MILL_VALUE), N'(All)') AS MILL_VALUE,
        NULLIF(TO_NCHAR(:AURT), N'(All)')       AS AURT,
        NULLIF(TO_NCHAR(:SEGEMENT), N'(All)')   AS SEGEMENT,
        NULLIF(TO_NCHAR(:CUSTNAME), N'(All)')   AS CUSTNAME,
        NULLIF(TO_NCHAR(:ZONES), N'(All)')      AS ZONES,
        NULLIF(TO_NCHAR(:IND_FRT), N'(All)')    AS IND_FRT,
        NULLIF(TO_NCHAR(:IND), N'(All)')        AS IND
    FROM dual
),
scope_args AS (
    SELECT f.*, CASE WHEN f.MILL_VALUE IS NULL AND f.AURT IS NULL AND f.SEGEMENT IS NULL AND f.CUSTNAME IS NULL AND f.ZONES IS NULL AND f.IND_FRT IS NULL AND f.IND IS NULL THEN 0 ELSE 1 END use_filter
    FROM filter_args f
),
selected_orders AS (
    SELECT e.ENC_CD_EPA, e.ENC_ID_ORDER, e.ENC_NO_ITEM, e.ENC_SEGMENT, e.ENC_ZONE
    FROM V_END_CUST_ORD_EPA e
    CROSS JOIN scope_args f
    WHERE f.use_filter = 1 AND ENC_CD_EPA = '0780'
      AND (
            (f.MILL_VALUE = N'1' AND (ENC_ODIA,ENC_IDIA) IN (('273.1','0'), ('273','0'), ('323.9','0'), ('355.6','0'), ('355.5','0'), ('406.4','0'), ('457','0'), ('457.2','0'), ('508','0'), ('558.8','0'), ('559','0'), ('610','0'), ('200','200'), ('250','250'), ('300','300'), ('400','400'), ('250','150'), ('300','200'), ('400','200')))
         OR (f.MILL_VALUE = N'2' AND (ENC_ODIA,ENC_IDIA) IN (('72','72'), ('80','80'), ('91.5','91.5'), ('90','90'), ('100','100'), ('132','132'), ('150','150'), ('200','100'), ('150','110'), ('88.9','0'), ('114.3','0'), ('127','0'), ('139.7','0'), ('165.1','0'), ('165.2','0'), ('168.3','0'), ('219.1','0')))
         OR (f.MILL_VALUE IS NULL)
      )
      AND (f.SEGEMENT IS NULL OR NVL(TO_NCHAR(ENC_SEGMENT), N'(Blank)') = f.SEGEMENT)
      AND (f.CUSTNAME IS NULL OR NVL(TO_NCHAR(ENC_CUST_NAME), N'(Blank)') = f.CUSTNAME)
      AND (f.IND_FRT  IS NULL OR NVL(TO_NCHAR(ENC_FRT_IND), N'(Blank)')  = f.IND_FRT)
      AND (f.ZONES    IS NULL OR NVL(TO_NCHAR(ENC_ZONE), N'(Blank)')     = f.ZONES)
      AND (f.IND IS NULL OR (
            (f.IND = N'OPEN' AND ENC_BILING_BLOCK IS NULL AND ENC_DELV_BLOCK IS NULL)
            OR
            (f.IND = N'BLOCKED' AND (ENC_BILING_BLOCK IS NOT NULL OR ENC_DELV_BLOCK IS NOT NULL))
        ))
      AND (f.AURT IS NULL OR NVL(TO_NCHAR(ENC_ORDER_TYPE), N'(Blank)') = f.AURT)
),
order_keys AS (
    SELECT DISTINCT ENC_CD_EPA, ENC_ID_ORDER, ENC_NO_ITEM FROM selected_orders
),
nums AS (
    SELECT 1 n FROM dual UNION ALL
    SELECT 2 n FROM dual UNION ALL
    SELECT 3 n FROM dual UNION ALL
    SELECT 4 n FROM dual UNION ALL
    SELECT 5 n FROM dual
),
fg_selected_orders AS (
    SELECT e.ENC_CD_EPA, e.ENC_ID_ORDER, e.ENC_NO_ITEM,
           CASE
               WHEN e.ENC_SEGMENT = 'Branded Products & Retail' THEN 1
               WHEN e.ENC_SEGMENT = 'Commercial & Exports' THEN 2
               WHEN e.ENC_SEGMENT = 'Construction and Solution' THEN 3
               WHEN e.ENC_SEGMENT = 'Engineering & Packaging - Tubes' THEN 4
               WHEN TRIM(e.ENC_SEGMENT) IS NULL THEN 5
               ELSE 0
           END AS row_no,
           CASE
               WHEN TRIM(e.ENC_FRT_IND) = 'P' THEN 1
               WHEN TRIM(e.ENC_FRT_IND) = 'T' THEN 2
               WHEN TRIM(e.ENC_FRT_IND) IS NULL THEN 3
               ELSE 0
           END AS freight_no
    FROM V_END_CUST_ORD_EPA e
    CROSS JOIN filter_args f
    WHERE (f.MILL_VALUE IS NULL
           OR (f.MILL_VALUE = N'1' AND (e.ENC_ODIA, e.ENC_IDIA) IN (
                     ('273.1','0'), ('273','0'), ('323.9','0'), ('355.6','0'), ('355.5','0'),
                     ('406.4','0'), ('457','0'), ('457.2','0'), ('508','0'), ('558.8','0'),
                     ('559','0'), ('610','0'), ('200','200'), ('250','250'), ('300','300'),
                     ('400','400'), ('250','150'), ('300','200'), ('400','200')
              ))
           OR (f.MILL_VALUE = N'2' AND (e.ENC_ODIA, e.ENC_IDIA) IN (
                     ('72','72'), ('80','80'), ('91.5','91.5'), ('90','90'), ('100','100'),
                     ('132','132'), ('150','150'), ('200','100'), ('150','110'), ('88.9','0'),
                     ('114.3','0'), ('127','0'), ('139.7','0'), ('165.1','0'), ('165.2','0'),
                     ('168.3','0'), ('219.1','0')
              )))
      AND (f.AURT IS NULL OR NVL(TO_NCHAR(e.ENC_ORDER_TYPE), N'(Blank)') = f.AURT)
      AND (f.SEGEMENT IS NULL OR NVL(TRIM(TO_NCHAR(e.ENC_SEGMENT)), N'(Blank)') = NVL(TRIM(f.SEGEMENT), N'(Blank)'))
      AND (f.CUSTNAME IS NULL OR NVL(TO_NCHAR(e.ENC_CUST_NAME), N'(Blank)') = f.CUSTNAME)
      AND (f.ZONES IS NULL OR NVL(TO_NCHAR(e.ENC_ZONE), N'(Blank)') = f.ZONES)
      AND (f.IND_FRT IS NULL OR NVL(TRIM(TO_NCHAR(e.ENC_FRT_IND)), N'(Blank)') = NVL(TRIM(f.IND_FRT), N'(Blank)'))
      AND (f.IND IS NULL
           OR (f.IND = N'OPEN' AND e.ENC_BILING_BLOCK IS NULL AND e.ENC_DELV_BLOCK IS NULL)
           OR (f.IND = N'BLOCKED' AND (e.ENC_BILING_BLOCK IS NOT NULL OR e.ENC_DELV_BLOCK IS NOT NULL)))
),
fg_lines AS (
    SELECT s.LOM_CD_EPA, s.LOM_ID_ORDER_CUS, s.LOM_ID_ORD_ITEM_CUS, s.LOM_MS_PIECE_ACTL,
           CASE WHEN SUBSTR(s.LOM_ID_BATCH,1,4) IN ('KPAP','KPMP') THEN NULL ELSE s.LOM_ID_BATCH END batch_key
    FROM V_LDP_PRODN s
    WHERE s.LOM_CD_STATUS IN ('WB','WE','WI','RD','WP')
      AND s.LOM_ID_ORDER_CUS IS NOT NULL
      AND EXISTS (SELECT 1 FROM fg_selected_orders o
                  WHERE o.ENC_CD_EPA=s.LOM_CD_EPA AND o.ENC_ID_ORDER=s.LOM_ID_ORDER_CUS
                    AND o.ENC_NO_ITEM=s.LOM_ID_ORD_ITEM_CUS AND o.row_no BETWEEN 1 AND 5)
),
fg_history AS (
    SELECT h.STB_ID_COIL, MAX(CASE WHEN h.STB_NEW_STATUS LIKE 'W%' AND h.STB_OLD_STATUS LIKE '%Q' THEN 1 ELSE 0 END) ok_flag
    FROM V_STATUS_BKUP h
    JOIN (SELECT DISTINCT batch_key FROM fg_lines WHERE batch_key IS NOT NULL) b ON b.batch_key=h.STB_ID_COIL
    GROUP BY h.STB_ID_COIL
),
fg_stock AS (
    SELECT s.LOM_CD_EPA,s.LOM_ID_ORDER_CUS,s.LOM_ID_ORD_ITEM_CUS,SUM(s.LOM_MS_PIECE_ACTL/1000) mt
    FROM fg_lines s LEFT JOIN fg_history h ON h.STB_ID_COIL=s.batch_key
    WHERE h.STB_ID_COIL IS NULL OR h.ok_flag=1
    GROUP BY s.LOM_CD_EPA,s.LOM_ID_ORDER_CUS,s.LOM_ID_ORD_ITEM_CUS
),
fg_rows AS (
    SELECT 1 AS row_no FROM dual UNION ALL
    SELECT 2 AS row_no FROM dual UNION ALL
    SELECT 3 AS row_no FROM dual UNION ALL
    SELECT 4 AS row_no FROM dual UNION ALL
    SELECT 5 AS row_no FROM dual
),
fg_cols AS (
    SELECT 1 AS col_no FROM dual UNION ALL
    SELECT 2 AS col_no FROM dual UNION ALL
    SELECT 3 AS col_no FROM dual UNION ALL
    SELECT 4 AS col_no FROM dual
),
fg_order_cells AS (
    SELECT DISTINCT
           s.LOM_CD_EPA, s.LOM_ID_ORDER_CUS, s.LOM_ID_ORD_ITEM_CUS,
           o.row_no, c.col_no, s.mt
    FROM fg_stock s
    JOIN fg_selected_orders o
      ON o.ENC_CD_EPA   = s.LOM_CD_EPA
     AND o.ENC_ID_ORDER = s.LOM_ID_ORDER_CUS
     AND o.ENC_NO_ITEM  = s.LOM_ID_ORD_ITEM_CUS
    JOIN fg_cols c ON (c.col_no = o.freight_no OR c.col_no = 4)
    WHERE o.row_no BETWEEN 1 AND 5
),
src_PDO AS (
SELECT
        SUM(CASE WHEN EPA.ENC_SEGMENT = 'Branded Products & Retail' AND EPA.ENC_FRT_IND = 'P' THEN LDP.EOP_WIP_QTY ELSE 0 END) AS P_DO_BPR_P,
        SUM(CASE WHEN EPA.ENC_SEGMENT = 'Branded Products & Retail' AND EPA.ENC_FRT_IND = 'T' THEN LDP.EOP_WIP_QTY ELSE 0 END) AS P_DO_BPR_T,
        SUM(CASE WHEN EPA.ENC_SEGMENT = 'Branded Products & Retail' AND EPA.ENC_FRT_IND IS NULL THEN LDP.EOP_WIP_QTY ELSE 0 END) AS P_DO_BPR_N,
        SUM(CASE WHEN EPA.ENC_SEGMENT = 'Branded Products & Retail' THEN LDP.EOP_WIP_QTY ELSE 0 END) AS P_DO_BPR_TOTAL,
        SUM(CASE WHEN EPA.ENC_SEGMENT = 'Commercial & Exports' AND EPA.ENC_FRT_IND = 'P' THEN LDP.EOP_WIP_QTY ELSE 0 END) AS P_DO_CE_P,
        SUM(CASE WHEN EPA.ENC_SEGMENT = 'Commercial & Exports' AND EPA.ENC_FRT_IND = 'T' THEN LDP.EOP_WIP_QTY ELSE 0 END) AS P_DO_CE_T,
        SUM(CASE WHEN EPA.ENC_SEGMENT = 'Commercial & Exports' AND EPA.ENC_FRT_IND IS NULL THEN LDP.EOP_WIP_QTY ELSE 0 END) AS P_DO_CE_N,
        SUM(CASE WHEN EPA.ENC_SEGMENT = 'Commercial & Exports' THEN LDP.EOP_WIP_QTY ELSE 0 END) AS P_DO_CE_TOTAL,
        SUM(CASE WHEN EPA.ENC_SEGMENT = 'Construction and Solution' AND EPA.ENC_FRT_IND = 'P' THEN LDP.EOP_WIP_QTY ELSE 0 END) AS P_DO_CS_P,
        SUM(CASE WHEN EPA.ENC_SEGMENT = 'Construction and Solution' AND EPA.ENC_FRT_IND = 'T' THEN LDP.EOP_WIP_QTY ELSE 0 END) AS P_DO_CS_T,
        SUM(CASE WHEN EPA.ENC_SEGMENT = 'Construction and Solution' AND EPA.ENC_FRT_IND IS NULL THEN LDP.EOP_WIP_QTY ELSE 0 END) AS P_DO_CS_N,
        SUM(CASE WHEN EPA.ENC_SEGMENT = 'Construction and Solution' THEN LDP.EOP_WIP_QTY ELSE 0 END) AS P_DO_CS_TOTAL,
        SUM(CASE WHEN EPA.ENC_SEGMENT = 'Engineering & Packaging - Tubes' AND EPA.ENC_FRT_IND = 'P' THEN LDP.EOP_WIP_QTY ELSE 0 END) AS P_DO_EP_P,
        SUM(CASE WHEN EPA.ENC_SEGMENT = 'Engineering & Packaging - Tubes' AND EPA.ENC_FRT_IND = 'T' THEN LDP.EOP_WIP_QTY ELSE 0 END) AS P_DO_EP_T,
        SUM(CASE WHEN EPA.ENC_SEGMENT = 'Engineering & Packaging - Tubes' AND EPA.ENC_FRT_IND IS NULL THEN LDP.EOP_WIP_QTY ELSE 0 END) AS P_DO_EP_N,
        SUM(CASE WHEN EPA.ENC_SEGMENT = 'Engineering & Packaging - Tubes' THEN LDP.EOP_WIP_QTY ELSE 0 END) AS P_DO_EP_TOTAL,
        SUM(CASE WHEN EPA.ENC_SEGMENT IS NULL AND EPA.ENC_FRT_IND = 'P' THEN LDP.EOP_WIP_QTY ELSE 0 END) AS P_DO_BLANK_P,
        SUM(CASE WHEN EPA.ENC_SEGMENT IS NULL AND EPA.ENC_FRT_IND = 'T' THEN LDP.EOP_WIP_QTY ELSE 0 END) AS P_DO_BLANK_T,
        SUM(CASE WHEN EPA.ENC_SEGMENT IS NULL AND EPA.ENC_FRT_IND IS NULL THEN LDP.EOP_WIP_QTY ELSE 0 END) AS P_DO_BLANK_N,
        SUM(CASE WHEN EPA.ENC_SEGMENT IS NULL THEN LDP.EOP_WIP_QTY ELSE 0 END) AS P_DO_BLANK_TOTAL
    FROM V_LDP_ORDER_PROG LDP
    JOIN V_END_CUST_ORD_EPA EPA ON LDP.EOP_CD_EPA=EPA.ENC_CD_EPA
      AND LDP.EOP_ID_ORDER=EPA.ENC_ID_ORDER AND LDP.EOP_NO_ITEM=EPA.ENC_NO_ITEM
    CROSS JOIN scope_args f
    LEFT JOIN order_keys k ON k.ENC_CD_EPA = LDP.EOP_CD_EPA
        AND k.ENC_ID_ORDER = LDP.EOP_ID_ORDER AND k.ENC_NO_ITEM = LDP.EOP_NO_ITEM
    WHERE (f.use_filter = 0 OR k.ENC_ID_ORDER IS NOT NULL)
      AND EPA.ENC_ST_ORDER='A' AND EPA.ENC_DT_ORD_CREATE>SYSDATE-365 AND EPA.ENC_CD_EPA='0780'
),
section_cells ("Table Number","Row Number","Column Number","Value") AS (
    SELECT 12 AS "Table Number",
           r.row_no AS "Row Number",
           c.col_no AS "Column Number",
           GREATEST(NVL(ROUND(SUM(x.mt), 0), 0), 0) AS "Value"
    FROM fg_rows r
    CROSS JOIN fg_cols c
    LEFT JOIN fg_order_cells x
      ON x.row_no = r.row_no AND x.col_no = c.col_no
    GROUP BY r.row_no, c.col_no
    UNION ALL
    SELECT 13, r.n, c.n, CASE r.n
        WHEN 1 THEN CASE c.n WHEN 1 THEN GREATEST(NVL(P_DO_BPR_P,0),0) WHEN 2 THEN GREATEST(NVL(P_DO_BPR_T,0),0) WHEN 3 THEN GREATEST(NVL(P_DO_BPR_N,0),0) WHEN 4 THEN GREATEST(NVL(P_DO_BPR_TOTAL,0),0) END
        WHEN 2 THEN CASE c.n WHEN 1 THEN GREATEST(NVL(P_DO_CE_P,0),0) WHEN 2 THEN GREATEST(NVL(P_DO_CE_T,0),0) WHEN 3 THEN GREATEST(NVL(P_DO_CE_N,0),0) WHEN 4 THEN GREATEST(NVL(P_DO_CE_TOTAL,0),0) END
        WHEN 3 THEN CASE c.n WHEN 1 THEN GREATEST(NVL(P_DO_CS_P,0),0) WHEN 2 THEN GREATEST(NVL(P_DO_CS_T,0),0) WHEN 3 THEN GREATEST(NVL(P_DO_CS_N,0),0) WHEN 4 THEN GREATEST(NVL(P_DO_CS_TOTAL,0),0) END
        WHEN 4 THEN CASE c.n WHEN 1 THEN GREATEST(NVL(P_DO_EP_P,0),0) WHEN 2 THEN GREATEST(NVL(P_DO_EP_T,0),0) WHEN 3 THEN GREATEST(NVL(P_DO_EP_N,0),0) WHEN 4 THEN GREATEST(NVL(P_DO_EP_TOTAL,0),0) END
        WHEN 5 THEN CASE c.n WHEN 1 THEN GREATEST(NVL(P_DO_BLANK_P,0),0) WHEN 2 THEN GREATEST(NVL(P_DO_BLANK_T,0),0) WHEN 3 THEN GREATEST(NVL(P_DO_BLANK_N,0),0) WHEN 4 THEN GREATEST(NVL(P_DO_BLANK_TOTAL,0),0) END
    END FROM src_PDO CROSS JOIN nums r CROSS JOIN nums c WHERE r.n <= 5 AND c.n <= 4
)
SELECT * FROM section_cells