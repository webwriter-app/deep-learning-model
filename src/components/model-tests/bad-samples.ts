import { widgetMsg } from "@webwriter/lit/localize";
import { LitElementWw } from "@webwriter/lit";
import { css, html, nothing } from "lit";
import { until } from "lit/directives/until.js";
import { property } from "lit/decorators.js";
import type * as TF from "@tensorflow/tfjs";
import type { Dataset, TransformedDataset } from "../../model/dataset/dataset";
import { evaluateSample } from "./sample-loss";

type Row = ReturnType<typeof evaluateSample> & { id: number; sample: Record<string, TF.Tensor> };

function release(row: Row) {
    row.predictions.forEach(t => t.dispose());
    Object.values(row.sample).forEach(t => t.dispose());
}

export class BadSamples extends LitElementWw {
    private readonly msg = widgetMsg(this);
    private revision = 0;

    static styles = css`
        :host { display: block; min-width: 0; max-width: 100%; }
        div { overflow-x: auto; }
        table { width: 100%; }
        td, th { text-align: start; padding-inline: .5em; overflow-wrap: anywhere; }
        img { max-width: 100%; }
        @media print {
            div { overflow: visible; }
            tr { break-inside: avoid; }
        }
    `;

    @property({attribute: false}) accessor model: TF.LayersModel;
    @property({attribute: false}) accessor rawDataset: Dataset;
    @property({attribute: false}) accessor tensorDataset: TransformedDataset;

    connectedCallback() {
        super.connectedCallback();
        if (this.hasUpdated) this.requestUpdate();
    }

    disconnectedCallback() {
        this.revision++;
        super.disconnectedCallback();
    }

    private async getBadSamples(revision: number) {
        const { model, rawDataset, tensorDataset } = this;
        const current = () => this.isConnected && this.revision === revision && this.model === model
            && this.rawDataset === rawDataset && this.tensorDataset === tensorDataset;
        const rows: Row[] = [];
        try {
            for (let id = rawDataset.validationEnd; id < rawDataset.length(); id++) {
                const sample = await tensorDataset.getSample(id);
                let retained = false;
                try {
                    if (!current()) return nothing;
                    const result = evaluateSample(model, sample);
                    rows.push({ id, sample, ...result });
                    retained = true;
                    rows.sort((a, b) => b.loss - a.loss);
                    if (rows.length > 6) release(rows.pop()!);
                } finally {
                    if (!retained) Object.values(sample).forEach(t => t.dispose());
                }
            }

            const inputs = model.inputNames.map(name => name.replace(/^in_/, ""));
            const outputs = model.outputNames.map(name => name.replace(/^out_/, ""));
            const features = tensorDataset.featureMaps;
            const body = [];
            for (const row of rows) {
                if (!current()) return nothing;
                const raw = rawDataset.getSample(row.id);
                const cells = inputs.map(key => html`<td>${features[key].renderTransformedValue(raw[key], this.msg)}</td>`);
                for (const [index, key] of outputs.entries()) {
                    const difference = await features[key].renderPredictionDifference(row.predictions[index], row.sample[key], this.msg);
                    cells.push(html`<td>${difference}</td>`);
                }
                body.push(html`<tr>${cells}<td>${row.loss.toFixed(3)}</td></tr>`);
            }
            const headers = [...inputs, ...outputs, this.msg("Loss")];
            return html`<div tabindex="0" role="region" aria-label=${this.msg("Worst Samples")}><table>
                <thead><tr>${headers.map(name => html`<th scope="col">${name}</th>`)}</tr></thead>
                <tbody>${body}</tbody>
            </table></div>`;
        } catch {
            return current() ? html`<p role="status">${this.msg("No Feature Data avaliable")}</p>` : nothing;
        } finally {
            rows.forEach(release);
        }
    }

    render() {
        const revision = ++this.revision;
        if (!this.model || !this.rawDataset || !this.tensorDataset) return html`<p>${this.msg("Loading model...")}</p>`;
        return html`${until(this.getBadSamples(revision), html`<p>${this.msg("Calculating Loss For Samples...")}</p>`)}`;
    }
}
