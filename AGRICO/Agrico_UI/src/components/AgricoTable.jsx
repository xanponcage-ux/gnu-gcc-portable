import { useEffect, useRef } from "react";
import { TabulatorFull as Tabulator } from "tabulator-tables";

// Column definitions are rebuilt by the legacy screens on every render.
// Recreate the grid only for new results or an explicit column revision.
export default function AgricoTable({
  id, rows, columns, onReady, revision, height, layout = "fitDataFill", paginationSize,
}) {
  const element = useRef(null);
  const definitions = useRef(columns);
  useEffect(() => { definitions.current = columns; }, [columns]);
  useEffect(() => {
    if (!rows?.length || !definitions.current?.length) return;
    const table = new Tabulator(element.current, {
      data: rows,
      columns: definitions.current,
      layout,
      ...(height ? { height } : { maxHeight: 400 }),
      ...(paginationSize ? { pagination: "local", paginationSize } : {}),
    });
    onReady(table);
    return () => {
      onReady(null);
      table.destroy();
    };
  }, [rows, revision, onReady, height, layout, paginationSize]);
  return <div id={id} ref={element} />;
}
