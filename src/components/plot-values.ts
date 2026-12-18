import { html, nothing } from "lit";

/** Readable data beside a canvas, without changing its layout or announcing every training step. */
export function plotValues(caption: string, columns: string[], rows: (string | number | null)[][]) {
    if (!rows.length) return nothing;
    return html`<div style="position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap">
        <table>
            <caption>${caption}</caption>
            <thead><tr>${columns.map(column => html`<th scope="col">${column}</th>`)}</tr></thead>
            <tbody>${rows.map(([key, ...values]) => html`<tr>
                <th scope="row">${key}</th>${values.map(value => html`<td>${value ?? ""}</td>`)}
            </tr>`)}</tbody>
        </table>
    </div>`;
}
