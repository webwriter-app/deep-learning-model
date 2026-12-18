import { str } from "@lit/localize";
import { plotValues } from "../plot-values";
import { evaluateSample } from "./sample-loss";
import { widgetMsg } from "@webwriter/lit/localize";
import { LitElementWw } from "@webwriter/lit";
import { BarController, BarElement, CategoryScale, Chart, LinearScale, Title, Tooltip } from "chart.js";
import { css, html, type PropertyValues } from "lit";
import { property, state } from "lit/decorators.js";
import type { Dataset, TransformedDataset } from "../../model/dataset/dataset";
import type * as TF from "@tensorflow/tfjs";
import getTF from "../../model/tflib";

Chart.register(BarController, BarElement, CategoryScale, LinearScale, Title, Tooltip);
const tf = await getTF();

/** Include the upper endpoint in the final bin and keep constant losses in a single bin. */
export function lossHistogram(errors: number[], locale: string) {
    const values = errors.filter(Number.isFinite);
    if (!values.length) return { labels: [], bins: [] };
    const min = values.reduce((a, b) => Math.min(a, b));
    const max = values.reduce((a, b) => Math.max(a, b));
    const format = new Intl.NumberFormat(locale, { maximumSignificantDigits: 3 }).format;
    if (min === max) return { labels: [format(min)], bins: [values.length] };
    const bins = new Array<number>(5).fill(0);
    const step = (max - min) / bins.length;
    for (const value of values) {
        const index = Math.min(bins.length - 1, Math.floor((value - min) / step));
        bins[index]++;
    }
    const labels = bins.map((_, i) => `${format(min + i * step)} – ${format(min + (i + 1) * step)}`);
    return { labels, bins };
}

export class LossDistribution extends LitElementWw {
    private readonly msg = widgetMsg(this);
    static styles = css`
        :host { display: block; max-width: 100%; }
        div { position: relative; height: 200px; break-inside: avoid; }
    `;

    @property({ attribute: false }) accessor model: TF.LayersModel;
    @property({ attribute: false }) accessor rawDataset: Dataset;
    @property({ attribute: false }) accessor tensorDataset: TransformedDataset;
    @state() private accessor errors: number[] | undefined;
    private chart?: Chart<"bar">;
    private revision = 0;

    connectedCallback() {
        super.connectedCallback();
        this.ownerDocument.addEventListener("ww-themechange", this.draw);
        if (this.hasUpdated) void this.calculate();
    }

    disconnectedCallback() {
        this.ownerDocument.removeEventListener("ww-themechange", this.draw);
        this.revision++;
        this.chart?.destroy();
        this.chart = undefined;
        super.disconnectedCallback();
    }

    protected updated(changed: PropertyValues) {
        super.updated(changed);
        if (!this.isConnected) return;
        if (changed.has("model") || changed.has("rawDataset") || changed.has("tensorDataset")) {
            void this.calculate();
        } else {
            this.draw();
        }
    }

    private async calculate() {
        const revision = ++this.revision;
        const { model, rawDataset, tensorDataset } = this;
        this.errors = undefined;
        if (!model || !rawDataset || !tensorDataset) return;
        const errors: number[] = [];
        try {
            for (let i = rawDataset.validationEnd; i < rawDataset.length(); i++) {
                const sample = await tensorDataset.getSample(i);
                try {
                    if (revision !== this.revision || this.model !== model) return;
                    const error = tf.tidy(() => evaluateSample(model, sample).loss);
                    errors.push(error);
                } finally {
                    Object.values(sample).forEach(t => t.dispose());
                }
            }
            if (revision === this.revision) this.errors = errors;
        } catch {
            if (revision === this.revision) this.errors = [];
        }
    }

    private draw = () => {
        if (!this.isConnected || !this.errors) return;
        const canvas = this.shadowRoot?.querySelector("canvas");
        if (!canvas) return;
        const { labels, bins } = lossHistogram(this.errors, this.lang || "en");
        const style = getComputedStyle(this);
        const title = this.msg("Loss Distribution");
        const data = {
            labels,
            datasets: [{ label: title, data: bins, backgroundColor: style.getPropertyValue("--ww-theme-accent-1").trim() || "#008ffb" }],
        };
        canvas.setAttribute("aria-label", title);
        if (!this.chart) {
            this.chart = new Chart(canvas, {
                type: "bar",
                data,
                options: {
                    responsive: true, maintainAspectRatio: false, animation: false, color: style.color,
                    plugins: { legend: { display: false }, title: { display: true, text: title, align: "start" } },
                    scales: { y: { min: 0 } },
                },
            });
        } else {
            this.chart.options.color = style.color;
            if (this.chart.options.plugins?.title) this.chart.options.plugins.title.text = title;
            this.chart.data = data;
            this.chart.update("none");
        }
    };

    private values() {
        const samples = this.errors?.filter(Number.isFinite) ?? [];
        if (!samples.length) return null;
        const { labels, bins } = lossHistogram(samples, this.lang || "en");
        return plotValues(
            this.msg("Loss Distribution"),
            [this.msg("Loss"), `n ${this.msg(str`of ${samples.length} Samples`)}`],
            labels.map((label, i) => [label, bins[i]]),
        );
    }

    render() {
        return html`
            ${!this.model ? html`<p>${this.msg("Loading model...")}</p>`
                : !this.errors ? html`<p>${this.msg("Calculating Loss Distribution...")}</p>`
                : !this.errors.length ? html`<p>${this.msg("No Feature Data avaliable")}</p>` : null}
            <div ?hidden=${!this.errors?.length}><canvas role="img"></canvas></div>
            ${this.values()}`;
    }
}
