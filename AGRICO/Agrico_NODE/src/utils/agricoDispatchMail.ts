import transporter from "../mailler";
import { DispatchBlock, PlanError } from "./agricoPlan";

const columns = [
  "Mat. No.", "Material Description", "Wt. P/P", "Bundle Size", "QTY.",
  "TOTAL BUNDLE", "TOTAL WEIGHT IN KG",
];
const cell = 'style="border:1px solid #222;padding:6px 8px;"';

function escapeHtml(value: string | number) {
  const escapes: Record<string, string> = {
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  };
  return String(value).replace(/[&<>"']/g, character => escapes[character]);
}

export function getDispatchSubject(value: unknown, blocks: DispatchBlock[]) {
  const routes = [...new Set(blocks.map(block => block.route))];
  const subject = value === undefined || value === "" ? `Dispatch Plan from ${routes.join(", ")}` : value;
  if (typeof subject !== "string" || !subject.trim() || /[\r\n\x00-\x1f]/.test(subject)) {
    throw new PlanError("Enter a valid Subject Title.");
  }
  if (subject.length > 200) {
    if (value) throw new PlanError("Subject Title may contain up to 200 characters.");
    return "Agrico Dispatch Plan";
  }
  return subject.trim();
}

export function renderDispatchMail(blocks: DispatchBlock[]) {
  const tables = blocks.map(block => {
    let pieces = 0;
    let bundles = 0;
    let weight = 0;
    const rows = block.rows.map(row => {
      pieces += row.quantity;
      bundles += row.totalBundles;
      weight += row.totalWeight;
      const values = [
        row.materialNo, row.description, row.weightPerPiece.toFixed(3), row.bundleSize,
        row.quantity, row.totalBundles, row.totalWeight,
      ];
      return `<tr>${values.map(value => `<td ${cell}>${escapeHtml(value)}</td>`).join("")}</tr>`;
    }).join("");

    return `<table style="border-collapse:collapse;margin:12px 0;font-family:Arial,sans-serif;font-size:13px">
      <thead>
        <tr><th colspan="7" style="border:1px solid #222;padding:7px;background:#ffff00">${escapeHtml(block.heading)}</th></tr>
        <tr style="color:#963634">${columns.map(column => `<th ${cell}>${column}</th>`).join("")}</tr>
      </thead>
      <tbody>${rows}</tbody>
      <tfoot><tr><th colspan="4" ${cell}>Total</th><th ${cell}>${pieces}</th><th ${cell}>${bundles}</th><th ${cell}>${weight}</th></tr></tfoot>
    </table>`;
  });

  return `<p>Dear Sir,</p><p>Please find the dispatch plan below for your review.</p>${tables.join("")}
    <p>With regards,<br>Agrico MES</p>`;
}

function addresses(value?: string) {
  return [...new Set((value || "").split(/[,;]/).map(address => address.trim()).filter(Boolean))];
}

export async function sendDispatchMail(subject: string, blocks: DispatchBlock[]) {
  const from = process.env.AGRINXT_PLAN_MAIL_FROM?.trim();
  const to = addresses(process.env.AGRINXT_PLAN_MAIL_TO);
  const cc = addresses(process.env.AGRINXT_PLAN_MAIL_CC).filter(address => !to.includes(address));
  if (!from || !to.length || !cc.length) {
    throw new Error("Agrico dispatch mail sender and recipients are not configured.");
  }
  const result = await transporter().sendMail({ from, to, cc, subject, html: renderDispatchMail(blocks) });
  if (result.rejected?.length) throw new Error("The SMTP relay rejected one or more dispatch mail recipients.");
}
