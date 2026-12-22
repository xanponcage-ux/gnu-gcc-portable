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
pending_items AS (
    SELECT p.EOP_ID_ORDER,p.EOP_NO_ITEM,SUM(p.PENDING_DO/1000) mt
    FROM LDPDBA.MV_PENDING_DO p CROSS JOIN scope_args f
    LEFT JOIN (SELECT DISTINCT ENC_ID_ORDER,ENC_NO_ITEM FROM order_keys) k
      ON k.ENC_ID_ORDER=p.EOP_ID_ORDER AND k.ENC_NO_ITEM=p.EOP_NO_ITEM
    WHERE f.use_filter=0 OR k.ENC_ID_ORDER IS NOT NULL
    GROUP BY p.EOP_ID_ORDER,p.EOP_NO_ITEM
),
order_zones AS (
    SELECT e.ENC_ID_ORDER,e.ENC_NO_ITEM,
           CASE WHEN MIN(UPPER(TRIM(e.ENC_ZONE)))=MAX(UPPER(TRIM(e.ENC_ZONE))) THEN MIN(UPPER(TRIM(e.ENC_ZONE))) END zone
    FROM V_END_CUST_ORD_EPA e
    JOIN pending_items pi ON pi.EOP_ID_ORDER=e.ENC_ID_ORDER AND pi.EOP_NO_ITEM=e.ENC_NO_ITEM
    CROSS JOIN scope_args f
    LEFT JOIN order_keys k ON k.ENC_CD_EPA = e.ENC_CD_EPA
        AND k.ENC_ID_ORDER = e.ENC_ID_ORDER AND k.ENC_NO_ITEM = e.ENC_NO_ITEM
    WHERE (f.use_filter = 0 OR k.ENC_ID_ORDER IS NOT NULL)
    GROUP BY e.ENC_ID_ORDER,e.ENC_NO_ITEM
),
pending AS (
SELECT CASE z.zone WHEN 'API' THEN 1 WHEN 'EAST' THEN 2 WHEN 'ETO' THEN 3
 WHEN 'NORTH' THEN 4 WHEN 'SOUTH' THEN 5 WHEN 'WEST' THEN 6 WHEN 'EXPORT' THEN 7 ELSE 8 END zone_id,
 p.mt FROM pending_items p LEFT JOIN order_zones z
 ON z.ENC_ID_ORDER=p.EOP_ID_ORDER AND z.ENC_NO_ITEM=p.EOP_NO_ITEM
),
section_cells ("Table Number","Row Number","Column Number","Value") AS (
SELECT 94,1,zone_id,SUM(mt) FROM pending GROUP BY zone_id
)
SELECT * FROM section_cells