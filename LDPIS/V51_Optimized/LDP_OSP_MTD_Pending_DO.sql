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
    SELECT 5 n FROM dual UNION ALL
    SELECT 6 n FROM dual
),
pending_items AS (
    SELECT p.EOP_ID_ORDER,p.EOP_NO_ITEM,SUM(p.PENDING_DO/1000) mt
    FROM LDPDBA.MV_PENDING_DO p CROSS JOIN scope_args f
    LEFT JOIN (SELECT DISTINCT ENC_ID_ORDER,ENC_NO_ITEM FROM order_keys) k
      ON k.ENC_ID_ORDER=p.EOP_ID_ORDER AND k.ENC_NO_ITEM=p.EOP_NO_ITEM
    WHERE f.use_filter=0 OR k.ENC_ID_ORDER IS NOT NULL
    GROUP BY p.EOP_ID_ORDER,p.EOP_NO_ITEM
),
pending_flags AS (
    SELECT e.ENC_ID_ORDER,e.ENC_NO_ITEM,
        MAX(CASE WHEN e.ENC_SEGMENT='Branded Products & Retail' THEN 1 END) has_v1,
        MAX(CASE WHEN e.ENC_SEGMENT='Commercial & Exports' THEN 1 END) has_v2,
        MAX(CASE WHEN e.ENC_SEGMENT='Construction and Solution' THEN 1 END) has_v3,
        MAX(CASE WHEN e.ENC_SEGMENT='Engineering & Packaging - Tubes' THEN 1 END) has_v4,
        MAX(CASE WHEN e.ENC_ZONE='API' THEN 1 END) has_z1,
        MAX(CASE WHEN e.ENC_ZONE='East' THEN 1 END) has_z2,
        MAX(CASE WHEN e.ENC_ZONE='North' THEN 1 END) has_z3,
        MAX(CASE WHEN e.ENC_ZONE='South' THEN 1 END) has_z4,
        MAX(CASE WHEN e.ENC_ZONE='West' THEN 1 END) has_z5,
        MAX(CASE WHEN e.ENC_ZONE='Export' THEN 1 END) has_z6
    FROM V_END_CUST_ORD_EPA e
    JOIN pending_items pi ON pi.EOP_ID_ORDER=e.ENC_ID_ORDER AND pi.EOP_NO_ITEM=e.ENC_NO_ITEM
    CROSS JOIN scope_args f
    LEFT JOIN order_keys k ON k.ENC_CD_EPA = e.ENC_CD_EPA
        AND k.ENC_ID_ORDER = e.ENC_ID_ORDER AND k.ENC_NO_ITEM = e.ENC_NO_ITEM
    WHERE (f.use_filter = 0 OR k.ENC_ID_ORDER IS NOT NULL)
      AND e.ENC_ST_ORDER='A' AND e.ENC_DT_ORD_CREATE>SYSDATE-365
    GROUP BY e.ENC_ID_ORDER,e.ENC_NO_ITEM
),
pending_split AS (
    SELECT GREATEST(NVL(ROUND(SUM(p.mt),0),0),0) pending_mt,
        ROUND(NVL(SUM(CASE WHEN o.has_v1=1 THEN p.mt END),0),0) pd_v1,
        ROUND(NVL(SUM(CASE WHEN o.has_v2=1 THEN p.mt END),0),0) pd_v2,
        ROUND(NVL(SUM(CASE WHEN o.has_v3=1 THEN p.mt END),0),0) pd_v3,
        ROUND(NVL(SUM(CASE WHEN o.has_v4=1 THEN p.mt END),0),0) pd_v4,
        ROUND(NVL(SUM(CASE WHEN o.has_z1=1 THEN p.mt END),0),0) pd_z1,
        ROUND(NVL(SUM(CASE WHEN o.has_z2=1 THEN p.mt END),0),0) pd_z2,
        ROUND(NVL(SUM(CASE WHEN o.has_z3=1 THEN p.mt END),0),0) pd_z3,
        ROUND(NVL(SUM(CASE WHEN o.has_z4=1 THEN p.mt END),0),0) pd_z4,
        ROUND(NVL(SUM(CASE WHEN o.has_z5=1 THEN p.mt END),0),0) pd_z5,
        ROUND(NVL(SUM(CASE WHEN o.has_z6=1 THEN p.mt END),0),0) pd_z6
    FROM pending_items p LEFT JOIN pending_flags o ON o.ENC_ID_ORDER=p.EOP_ID_ORDER AND o.ENC_NO_ITEM=p.EOP_NO_ITEM
),
loaded AS (
    SELECT b.LOM_CD_EPA,b.LOM_ID_ORDER_CUS,b.LOM_ID_ORD_ITEM_CUS,SUM(b.LOM_MS_PIECE_ACTL/1000) mt
    FROM V_LDP_PRODN b
    CROSS JOIN scope_args f
    LEFT JOIN order_keys k ON k.ENC_CD_EPA = b.LOM_CD_EPA
        AND k.ENC_ID_ORDER = b.LOM_ID_ORDER_CUS AND k.ENC_NO_ITEM = b.LOM_ID_ORD_ITEM_CUS
    WHERE (f.use_filter = 0 OR k.ENC_ID_ORDER IS NOT NULL)
      AND b.LOM_CD_STATUS='WL'
      AND b.LOM_DT_LOADING BETWEEN TRUNC(LAST_DAY(ADD_MONTHS(SYSDATE,-1))+1) AND SYSDATE-1
    GROUP BY b.LOM_CD_EPA,b.LOM_ID_ORDER_CUS,b.LOM_ID_ORD_ITEM_CUS
),
loaded_total AS (
    SELECT NVL(ROUND(SUM(mt),0),0) loaded_mt FROM loaded
),
loaded_split AS (
    SELECT NVL(ROUND(SUM(CASE WHEN g.EOP_SEGEMENT='Branded Products & Retail' THEN m.mt END),0),0) mtd_v1,
        NVL(ROUND(SUM(CASE WHEN g.EOP_SEGEMENT='Commercial & Exports' THEN m.mt END),0),0) mtd_v2,
        NVL(ROUND(SUM(CASE WHEN g.EOP_SEGEMENT='Construction and Solution' THEN m.mt END),0),0) mtd_v3,
        NVL(ROUND(SUM(CASE WHEN g.EOP_SEGEMENT='Engineering & Packaging - Tubes' THEN m.mt END),0),0) mtd_v4,
        NVL(ROUND(SUM(CASE WHEN g.EOP_ZONE='API' THEN m.mt END),0),0) mtd_z1,
        NVL(ROUND(SUM(CASE WHEN g.EOP_ZONE='East' THEN m.mt END),0),0) mtd_z2,
        NVL(ROUND(SUM(CASE WHEN g.EOP_ZONE='North' THEN m.mt END),0),0) mtd_z3,
        NVL(ROUND(SUM(CASE WHEN g.EOP_ZONE='South' THEN m.mt END),0),0) mtd_z4,
        NVL(ROUND(SUM(CASE WHEN g.EOP_ZONE='West' THEN m.mt END),0),0) mtd_z5,
        NVL(ROUND(SUM(CASE WHEN g.EOP_ZONE='Export' THEN m.mt END),0),0) mtd_z6
    FROM loaded m JOIN V_LDP_ORDER_PROG g ON g.EOP_CD_EPA=m.LOM_CD_EPA
      AND g.EOP_ID_ORDER=m.LOM_ID_ORDER_CUS AND g.EOP_NO_ITEM=m.LOM_ID_ORD_ITEM_CUS
),
roll_plan AS (
    SELECT GREATEST(NVL(TO_NUMBER(CD_VALUE),0),0) roll_osp FROM V_CODES
    WHERE CD_TYPE='TB068' AND CD_DESC='RollingOSP'
),
plans AS (
    SELECT SUM(CASE WHEN CD_TYPE LIKE 'TBLEU-V%' AND CD_DESC='Branded Products & Retail' THEN TO_NUMBER(CD_VALUE) END) osp_v1,
        SUM(CASE WHEN CD_TYPE LIKE 'TBLEU-V%' AND CD_DESC='Commercial & Exports' THEN TO_NUMBER(CD_VALUE) END) osp_v2,
        SUM(CASE WHEN CD_TYPE LIKE 'TBLEU-V%' AND CD_DESC='Construction and Solution' THEN TO_NUMBER(CD_VALUE) END) osp_v3,
        SUM(CASE WHEN CD_TYPE LIKE 'TBLEU-V%' AND CD_DESC='Engineering & Packaging - Tubes' THEN TO_NUMBER(CD_VALUE) END) osp_v4,
        SUM(CASE WHEN CD_TYPE LIKE 'TBLEU-Z%' AND CD_DESC='API' THEN TO_NUMBER(CD_VALUE) END) osp_z1,
        SUM(CASE WHEN CD_TYPE LIKE 'TBLEU-Z%' AND CD_DESC='EAST' THEN TO_NUMBER(CD_VALUE) END) osp_z2,
        SUM(CASE WHEN CD_TYPE LIKE 'TBLEU-Z%' AND CD_DESC='NORTH' THEN TO_NUMBER(CD_VALUE) END) osp_z3,
        SUM(CASE WHEN CD_TYPE LIKE 'TBLEU-Z%' AND CD_DESC='SOUTH' THEN TO_NUMBER(CD_VALUE) END) osp_z4,
        SUM(CASE WHEN CD_TYPE LIKE 'TBLEU-Z%' AND CD_DESC='WEST' THEN TO_NUMBER(CD_VALUE) END) osp_z5,
        SUM(CASE WHEN CD_TYPE LIKE 'TBLEU-Z%' AND CD_DESC='EXPORT' THEN TO_NUMBER(CD_VALUE) END) osp_z6
    FROM V_CODES WHERE CD_DESC1='NOV-26' AND (CD_TYPE LIKE 'TBLEU-V%' OR CD_TYPE LIKE 'TBLEU-Z%')
),
section_cells ("Table Number","Row Number","Column Number","Value") AS (
    SELECT 14,1,1,roll_osp FROM roll_plan
    UNION ALL
    SELECT 14,1,2,GREATEST(loaded_mt,0) FROM loaded_total
    UNION ALL
    SELECT 14,1,3,roll_osp-GREATEST(loaded_mt,0) FROM roll_plan CROSS JOIN loaded_total
    UNION ALL
    SELECT 14,1,4,pending_mt FROM pending_split
    UNION ALL
    SELECT 15, r.n, c.n, CASE r.n
        WHEN 1 THEN CASE c.n WHEN 1 THEN GREATEST(NVL(osp_v1,0),0) WHEN 2 THEN GREATEST(mtd_v1,0) WHEN 3 THEN GREATEST(NVL(osp_v1-mtd_v1,0),0) WHEN 4 THEN GREATEST(pd_v1,0) END
        WHEN 2 THEN CASE c.n WHEN 1 THEN GREATEST(NVL(osp_v2,0),0) WHEN 2 THEN GREATEST(mtd_v2,0) WHEN 3 THEN GREATEST(NVL(osp_v2-mtd_v2,0),0) WHEN 4 THEN GREATEST(pd_v2,0) END
        WHEN 3 THEN CASE c.n WHEN 1 THEN GREATEST(NVL(osp_v3,0),0) WHEN 2 THEN GREATEST(mtd_v3,0) WHEN 3 THEN GREATEST(NVL(osp_v3-mtd_v3,0),0) WHEN 4 THEN GREATEST(pd_v3,0) END
        WHEN 4 THEN CASE c.n WHEN 1 THEN GREATEST(NVL(osp_v4,0),0) WHEN 2 THEN GREATEST(mtd_v4,0) WHEN 3 THEN GREATEST(NVL(osp_v4-mtd_v4,0),0) WHEN 4 THEN GREATEST(pd_v4,0) END
    END FROM plans CROSS JOIN loaded_split CROSS JOIN pending_split CROSS JOIN nums r CROSS JOIN nums c WHERE r.n <= 4 AND c.n <= 4
    UNION ALL
    SELECT 15,5,2,GREATEST(loaded_mt-(mtd_v1+mtd_v2+mtd_v3+mtd_v4),0) FROM loaded_total CROSS JOIN loaded_split
    UNION ALL
    SELECT 16, r.n, c.n, CASE r.n
        WHEN 1 THEN CASE c.n WHEN 1 THEN GREATEST(NVL(osp_z1,0),0) WHEN 2 THEN GREATEST(mtd_z1,0) WHEN 3 THEN GREATEST(NVL(osp_z1-mtd_z1,0),0) WHEN 4 THEN GREATEST(pd_z1,0) END
        WHEN 2 THEN CASE c.n WHEN 1 THEN GREATEST(NVL(osp_z2,0),0) WHEN 2 THEN GREATEST(mtd_z2,0) WHEN 3 THEN GREATEST(NVL(osp_z2-mtd_z2,0),0) WHEN 4 THEN GREATEST(pd_z2,0) END
        WHEN 3 THEN CASE c.n WHEN 1 THEN GREATEST(NVL(osp_z3,0),0) WHEN 2 THEN GREATEST(mtd_z3,0) WHEN 3 THEN GREATEST(NVL(osp_z3-mtd_z3,0),0) WHEN 4 THEN GREATEST(pd_z3,0) END
        WHEN 4 THEN CASE c.n WHEN 1 THEN GREATEST(NVL(osp_z4,0),0) WHEN 2 THEN GREATEST(mtd_z4,0) WHEN 3 THEN GREATEST(NVL(osp_z4-mtd_z4,0),0) WHEN 4 THEN GREATEST(pd_z4,0) END
        WHEN 5 THEN CASE c.n WHEN 1 THEN GREATEST(NVL(osp_z5,0),0) WHEN 2 THEN GREATEST(mtd_z5,0) WHEN 3 THEN GREATEST(NVL(osp_z5-mtd_z5,0),0) WHEN 4 THEN GREATEST(pd_z5,0) END
        WHEN 6 THEN CASE c.n WHEN 1 THEN GREATEST(NVL(osp_z6,0),0) WHEN 2 THEN GREATEST(mtd_z6,0) WHEN 3 THEN GREATEST(NVL(osp_z6-mtd_z6,0),0) WHEN 4 THEN GREATEST(pd_z6,0) END
    END FROM plans CROSS JOIN loaded_split CROSS JOIN pending_split CROSS JOIN nums r CROSS JOIN nums c WHERE r.n <= 6 AND c.n <= 4
    UNION ALL
    SELECT 16,7,2,GREATEST(loaded_mt-(mtd_z1+mtd_z2+mtd_z3+mtd_z4+mtd_z5+mtd_z6),0) FROM loaded_total CROSS JOIN loaded_split
)
SELECT * FROM section_cells