import "@webwriter/lit/shoelace.css";
import SlButton from "@shoelace-style/shoelace/dist/components/button/button.component.js";
import SlButtonGroup from "@shoelace-style/shoelace/dist/components/button-group/button-group.component.js";
import SlIcon from "@shoelace-style/shoelace/dist/components/icon/icon.component.js";
import SlInput from "@shoelace-style/shoelace/dist/components/input/input.component.js";
import SlOption from "@shoelace-style/shoelace/dist/components/option/option.component.js";
import SlSelect from "@shoelace-style/shoelace/dist/components/select/select.component.js";
import { LitElementWw } from "@webwriter/lit";
import { localizer } from "@webwriter/lit/localize";
import { css, html, TemplateResult } from "lit";
import { customElement, property, query } from "lit/decorators.js";
import { localeOptions } from "../../localization/locale-options";
import { BadSamples } from "../components/model-tests/bad-samples";
import { LossDistribution } from "../components/model-tests/loss-distribution";
import { hostStyles } from "../components/host.styles";
import { WidgetReference } from "../components/widget-reference";
import { WebwriterFeatureEngineering } from "./webwriter-feature-engineering";
import { WebwriterModelTraining } from "./webwriter-model-training";

import type * as TF from "@tensorflow/tfjs";


/**
 * The evaluation step of a deep learning lesson: shows how a trained model does on the test samples (about 10 % of the
 * dataset) as a loss distribution or as the worst-predicted samples. `featurewidgetid` names the
 * `<webwriter-feature-engineering>`, `modelwidgetid` the `<webwriter-model-training>`. It needs a checkpoint from
 * training.
 *
 * @attr {string} selectedmodelname - The checkpoint to evaluate: "best" (default), saved at each new lowest validation
 * loss, or "epoch-N", saved when a training run ended at epoch N. Students can switch it in the widget.
 *
 * @part test - The result of the selected test.
 */
@customElement("webwriter-model-evaluation")
export class WebwriterModelEvaluation extends LitElementWw {
    /** @internal */
    static scopedElements = {
        "sl-button": SlButton,
        "sl-button-group": SlButtonGroup,
        "sl-option": SlOption,
        "sl-select": SlSelect,
        "sl-input":SlInput,
        "sl-icon": SlIcon,
        "loss-dist": LossDistribution,
        "bad-samples": BadSamples
    }

    static styles = [hostStyles, css`
        #container {
            display: flex;
            flex-direction: row;
            flex-wrap: wrap;
            align-content: flex-start;
            justify-content: center;
            align-items: flex-start;
            gap: 5px;
        }
        #container *  {
            flex-grow: 1;
        }
        #top {
            width: 100%;
            display: flex;
            align-items: flex-end;
        }
        .input, .output {
            padding: 5px 10px;
            position: relative;
            border: 1px solid lightgrey;
            border-radius: 5px;
        }
        .input > *, .output > * {
            width: 100%;
        }
        .input > p, .output > p {
            margin: 0px;
            font-size: 16px;
        }
        #test-select, #epoch-select {
            max-width: 100%;
        }
        @media print {
            #test-select, #epoch-select {
                display: none;
            }
        }
    `]

    get options() {
        return {
            featureWidgetId: {type: "reference" as const, selector: "webwriter-feature-engineering", label: this.msg("Feature source")},
            modelWidgetId: {type: "reference" as const, selector: "webwriter-model-training", label: this.msg("Model source")},
        }
    }

    readonly localize = localizer(this, localeOptions);
    public readonly msg = this.localize.msg;

    /**
     * The `id` of the `<webwriter-feature-engineering>` widget whose dataset this widget uses.
     */
    @property({ type: String, attribute: true, reflect: true })
    accessor featureWidgetId: string;

    /**
     * The `id` of the `<webwriter-model-training>` widget whose checkpoints are evaluated, not the id of the
     * `<webwriter-model-designing>` widget.
     */
    @property({ type: String, attribute: true, reflect: true })
    accessor modelWidgetId: string;

    /** The checkpoint in use, documented as the `selectedmodelname` attribute of the class. */
    @property({ type: String, attribute: true, reflect: true })
    private accessor selectedModelName: string;

    private readonly features = new WidgetReference<WebwriterFeatureEngineering>(
        this, () => this.featureWidgetId, "webwriter-feature-engineering", "change", () => this.featuresChanged(),
    );
    private readonly training = new WidgetReference<WebwriterModelTraining>(
        this, () => this.modelWidgetId, "webwriter-model-training", "finished", () => this.modelChanged(),
    );

    @query("#epoch-select")
    private accessor modelName: SlSelect;

    @query("#test-select")
    private accessor testSelect: SlSelect;

    private testElem: TemplateResult;

    private model: TF.LayersModel | null = null;

    private getModelSelect() {
        const models = this.training.value?.getAvailableModels();
        if (!models) return html`${this.msg("Loading models...")}`;
        return html`<sl-select label=${this.msg("Model version")} id="epoch-select" value=${this.selectedModelName} @sl-change=${this.selectedModelChange}>${models.map(model => html`<sl-option value=${model}>${model}</sl-option>`)}</sl-select>`;
    }

    private selectedModelChange() {
        this.selectedModelName = this.modelName.value as string;
        this.modelChanged();
    }

    private revision = 0;

    private modelChanged() {
        this.revision++;
        this.model?.dispose();
        this.model = null;
        this.testElem = html``;
        this.requestUpdate();
    }

    private featuresChanged() {
        this.modelChanged();
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this.modelChanged();
    }

    /** Renders the test results when the test changes. */
    private async testChange() {
        let test = this.testSelect.value as string;
        const source = this.training.value;
        const dataset = this.features.value?.getDataset();
        if (!source || !dataset?.tensorDataset) return;
        const revision = ++this.revision;
        const model = await source.getModel(this.selectedModelName).catch(() => null);
        if (revision !== this.revision || !this.isConnected) {
            model?.dispose();
            return;
        }
        this.model?.dispose();
        this.model = model;
        if (!model) {
            this.testElem = html`<p>${this.msg("No Model avaiable.")}</p>`;
            this.requestUpdate();
            return;
        }
        const { rawDataset, tensorDataset } = dataset;
        if (test == "loss-dist") {
            this.testElem = html`<loss-dist .model=${model} .rawDataset=${rawDataset} .tensorDataset=${tensorDataset}></loss-dist>`
        }
        if (test == "bad-samples") {
            this.testElem = html`<bad-samples .model=${model} .rawDataset=${rawDataset} .tensorDataset=${tensorDataset}></bad-samples>`
        }
        this.requestUpdate();
    }

    public render(): TemplateResult {
        if (this.selectedModelName == null || this.selectedModelName == "")
            this.selectedModelName = "best";

        return html`
        ${this.getModelSelect()}
        <sl-select label=${this.msg("Test / Evaluation")} id="test-select" @sl-change=${this.testChange}>
            <sl-option value="loss-dist">${this.msg("Loss Distribution")}</sl-option>
            <sl-option value="bad-samples">${this.msg("Worst Samples")}</sl-option>
        </sl-select>
        <div id="test-container" part="test">
            ${this.testElem}
        </div>`
    }
}
