import "@webwriter/lit/shoelace.css";
import SlButton from "@shoelace-style/shoelace/dist/components/button/button.component.js";
import SlButtonGroup from "@shoelace-style/shoelace/dist/components/button-group/button-group.component.js";
import SlIcon from "@shoelace-style/shoelace/dist/components/icon/icon.component.js";
import SlIconButton from "@shoelace-style/shoelace/dist/components/icon-button/icon-button.component.js";
import SlInput from "@shoelace-style/shoelace/dist/components/input/input.component.js";
import SlOption from "@shoelace-style/shoelace/dist/components/option/option.component.js";
import SlSelect from "@shoelace-style/shoelace/dist/components/select/select.component.js";
import { LitElementWw } from "@webwriter/lit";
import { localizer } from "@webwriter/lit/localize";
import { css, html, TemplateResult } from "lit";
import { customElement, property, query } from "lit/decorators.js";
import { localeOptions } from "../../localization/locale-options";
import { ClassInput } from "../components/inference-fields/class-input";
import { ClassTable } from "../components/inference-fields/class-output";
import { TensorImage } from "../components/inference-fields/image";
import { DrawingCanvas } from "../components/inference-fields/image-input";
import { InputElement, OutputElement } from "../components/inference-fields/inference-interfaces";
import { NumberInput } from "../components/inference-fields/number-input";
import { NumberOutput } from "../components/inference-fields/number-output";
import { hostStyles } from "../components/host.styles";
import { WidgetReference } from "../components/widget-reference";
import { WebwriterFeatureEngineering } from "./webwriter-feature-engineering";
import { WebwriterModelTraining } from "./webwriter-model-training";

import type * as TF from "@tensorflow/tfjs";


/**
 * The try-out step of a deep learning lesson: students set their own inputs (draw an image, pick a class, move a
 * number slider within the dataset's range) or take a random sample and see the prediction. `featurewidgetid` names
 * the `<webwriter-feature-engineering>`, `modelwidgetid` the `<webwriter-model-training>`. It needs a checkpoint from
 * training.
 *
 * The drawing area takes pen, touch and mouse. "Show Random Test Sample" fills the inputs from a random sample without a pointer.
 *
 * @attr {string} selectedmodelname - The checkpoint to use: "best" (default), saved at each new lowest validation loss,
 * or "epoch-N", saved when a training run ended at epoch N. Students can switch it in the widget.
 *
 * @part inputs - The input fields of the model.
 * @part outputs - The predicted outputs of the model.
 */
@customElement("webwriter-model-prediction")
export class WebwriterModelPrediction extends LitElementWw {
    /** @internal */
    static scopedElements = {
        "sl-button": SlButton,
        "sl-button-group": SlButtonGroup,
        "sl-option": SlOption,
        "sl-select": SlSelect,
        "sl-input":SlInput,
        "sl-icon": SlIcon,
        "sl-icon-button": SlIconButton,
        "drawing-canvas": DrawingCanvas,
        "class-table": ClassTable,
        "tensor-image": TensorImage,
        "class-input": ClassInput,
        "number-output": NumberOutput,
        "number-input": NumberInput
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
        #inputs, #outputs {
            max-width: 50%;
        }
        p {
            margin: 5px 0px;
        }
        #inputs, #outputs {
            min-width: min(100%, 14rem);
        }
        @container (max-width: 520px) {
            #top {
                flex-wrap: wrap;
                gap: 5px;
            }
            #top > * {
                flex: 1 1 100%;
            }
        }
        @media print {
            #top, #test-select {
                display: none;
            }
            .input, .output {
                break-inside: avoid;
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
     * The `id` of the `<webwriter-model-training>` widget whose checkpoints are used, not the id of the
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

    private model: TF.LayersModel | null = null;
    private predictionInterval?: ReturnType<typeof setInterval>;

    private predicting = false;

    connectedCallback() {
        super.connectedCallback();
        // Started here (not in the constructor) so that a re-inserted widget predicts again.
        this.predictionInterval = setInterval(() => this.predict(), 200);
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        clearInterval(this.predictionInterval);
        this.revision++;
        this.model?.dispose();
        this.model = null;
    }

    /** A new dataset can arrive before the saved model's columns have been encoded again. */
    private get predictionData() {
        const model = this.model;
        const tensorDataset = this.features.value?.getDataset().tensorDataset;
        if (!model || !tensorDataset) return null;
        const { featureMaps } = tensorDataset;
        const fields = (names: string[], prefix: RegExp) => {
            const result = [];
            for (const id of names) {
                const key = id.replace(prefix, "");
                if (!Object.hasOwn(featureMaps, key) || !featureMaps[key]) return null;
                result.push({ id, key, transform: featureMaps[key] });
            }
            return result;
        };
        const inputs = fields(model.inputNames, /^in_/);
        const outputs = fields(model.outputNames, /^out_/);
        if (!inputs || !outputs) return null;
        const current = () => this.isConnected && this.model === model && this.features.value?.getDataset().tensorDataset === tensorDataset;
        return { model, tensorDataset, inputs, outputs, current };
    }

    private fillWithRandomSample() {
        if (!this.features.value)
            return;
        let {rawDataset} = this.features.value?.getDataset() ?? {}
        if (!rawDataset)
            return;
        const count = rawDataset.length() - rawDataset.validationEnd;
        if (count > 0) void this.fillWithSample(rawDataset.validationEnd + Math.floor(Math.random() * count));
    }

    /** Fields may be asynchronous. Keep the cloned sample alive only while they are reading it. */
    private async fillWithSample(id: number) {
        const data = this.predictionData;
        if (!data) return;
        const sample = await data.tensorDataset.getSample(id);
        try {
            for (const { id, key, transform } of data.inputs) {
                if (!data.current() || !sample[key]) return;
                const field = this.shadowRoot?.getElementById(id) as InputElement | null;
                if (!field) return;
                await field.setTensor(sample[key], transform);
            }
        } finally {
            Object.values(sample).forEach(tensor => tensor.dispose());
        }
    }

    /** Is periodically called and will invoke the input fields values on the model to update the output fields. */
    private async predict() {
        if (this.predicting) return;
        this.predicting = true;
        try {
            await this.runPrediction();
        } finally {
            this.predicting = false;
        }
    }

    private async runPrediction() {
        const data = this.predictionData;
        if (!data) return;
        const inputs: TF.Tensor[] = [];
        let outputs: TF.Tensor[] = [];
        try {
            for (const { id, transform } of data.inputs) {
                const field = this.shadowRoot?.getElementById(id) as InputElement | null;
                if (!field) return;
                const tensor = await field.getTensor(transform);
                try {
                    if (!data.current()) return;
                    inputs.push(tensor.reshape([1, ...tensor.shape]));
                } finally {
                    tensor.dispose();
                }
            }
            const result = data.model.predict(inputs, { batchSize: 1 });
            outputs = Array.isArray(result) ? result : [result];
            for (const [i, { id, transform }] of data.outputs.entries()) {
                if (!data.current()) return;
                const field = this.shadowRoot?.getElementById(id) as OutputElement | null;
                if (field && outputs[i]) await field.setTensor(outputs[i], transform);
            }
        } finally {
            inputs.forEach(tensor => tensor.dispose());
            outputs.forEach(tensor => tensor.dispose());
        }
    }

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

    private async modelChanged() {
        const revision = ++this.revision;
        this.model?.dispose();
        this.model = null;
        this.requestUpdate();
        const source = this.training.value;
        if (!source) return;
        const model = await source.getModel(this.selectedModelName || "best").catch(() => null);
        if (revision !== this.revision || !this.isConnected) {
            model?.dispose();
            return;
        }
        this.model = model;
        this.featuresChanged();
    }

    private async featuresChanged() {
        this.requestUpdate();
        await this.updateComplete;
        if (this.isConnected && this.model) this.fillWithRandomSample();
    }

    public render(): TemplateResult {
        if (this.selectedModelName == null || this.selectedModelName == "")
            this.selectedModelName = "best";

        const data = this.predictionData;
        return html`<div id="container">
            <div id="top">
                ${this.getModelSelect()}
                <sl-button ?disabled=${!data} @click=${this.fillWithRandomSample}>${this.msg("Show Random Test Sample")}</sl-button>
            </div>
            ${data ? html`
                <div id="inputs" part="inputs">
                    <div class="input"><p>🡺 ${this.msg("Inputs")}</p></div>
                    ${data.inputs.map(({ id, key, transform }) => html`<div class="input"><p>${key}</p>${transform.getInputElement(id)}</div>`)}
                </div>
                <div id="outputs" part="outputs">
                    <div class="output"><p>${this.msg("Outputs")} 🡺</p></div>
                    ${data.outputs.map(({ id, key, transform }) => html`<div class="output"><p>${key}</p>${transform.getOutputElement(id)}</div>`)}
                </div>
            ` : html`<p role="status">${this.model ? this.msg("No Feature Data avaliable") : this.msg("No Model avaiable.")}</p>`}
        </div>`
    }
}
