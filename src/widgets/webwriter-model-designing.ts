import type { MsgFn } from "@lit/localize";
import SlButton from "@shoelace-style/shoelace/dist/components/button/button.component.js";
import SlButtonGroup from "@shoelace-style/shoelace/dist/components/button-group/button-group.component.js";
import SlIcon from "@shoelace-style/shoelace/dist/components/icon/icon.component.js";
import SlIconButton from "@shoelace-style/shoelace/dist/components/icon-button/icon-button.component.js";
import SlInput from "@shoelace-style/shoelace/dist/components/input/input.component.js";
import SlOption from "@shoelace-style/shoelace/dist/components/option/option.component.js";
import SlTooltip from "@shoelace-style/shoelace/dist/components/tooltip/tooltip.component.js";
import SlSelect from "@shoelace-style/shoelace/dist/components/select/select.component.js";
import { LitElementWw } from "@webwriter/lit";
import { jsonData } from "@webwriter/lit/data";
import { localizer } from "@webwriter/lit/localize";
import { Shortcuts } from "@webwriter/lit/shortcuts";
import { css, html, TemplateResult } from "lit";
import { customElement, property, query, state } from "lit/decorators.js";
import { localeOptions } from "../../localization/locale-options";
import { hostStyles } from "../components/host.styles";
import { ModelEditor } from "../components/model-editor";
import { AiWidgetsReferenceSelect } from "../components/reference-element-select";
import { analyze, exportLayers, featureSizes, importLayers, type FeatureSizes, type LayerState } from "../model/network";
import { WebwriterFeatureEngineering } from "./webwriter-feature-engineering";

type Labelled = { msg: MsgFn };

/**
 * The model step of a deep learning lesson: students build a neural network from layers and wire them on a canvas.
 * `featurewidgetid` names the `<webwriter-feature-engineering>` whose encoded columns the input and output layers
 * select. Each input layer takes one column (join several with a "concat" layer); the layer before an output must give
 * that column's size (the number of classes, or 1 for a number). An invalid layer blocks training.
 *
 * Arrow keys move the selected layer, Enter on a port starts a connection, Delete removes the selection; on a touch
 * screen, tap a port and then another. Conversions: the design leaves and enters as a `.json` file
 * (`application/json`) that replaces the whole design.
 *
 * @data {schemas/design.schema.json} - The layers, their settings, positions and connections.
 *
 * @part editor - The canvas with the layers and their connections.
 */
@customElement("webwriter-model-designing")
export class WebwriterModelDesigning extends LitElementWw {
    static styles = [hostStyles, css`
    :host {
      font-size: 0.9rem;
    }
    :host([contenteditable][editmode="hidden"]) {
      min-height: 30px;
      background:lightgray;
      font-size: inherit;
    }
    #stats {
        display: flex;
        flex-direction: row;
        flex-wrap: nowrap;
        justify-content: flex-start;
        align-items: center;
        gap: 0px 20px;
        margin-bottom: 10px;
    }
    #content {
        position:relative;
    }
    #stats p {
        margin: 0px;
    }
    #add {
        background-color:rgba(255,255,255,0.8);
        position: absolute;
        bottom: 25px;
        left:3px;
        width: calc(100% - 24px);
        display: flex;
        flex-direction: row;
        flex-wrap: nowrap;
        justify-content: flex-start;
        align-items: center;
        align-content: flex-end;
        gap: 5px 15px;
        overflow: auto;
        padding: 5px 10px;
    }
    #add > * {
        flex-grow:1;
    }
    #add * > *{
        width: 100%;
    }
    .group {
        padding-top: 18px;
        position:relative;
        display: flex;
        flex-direction: row;
        align-items: flex-end;
        gap:5px;
    }
    .group p {
        position:absolute;
        margin:0px;
        font-size: 15px;
        top: -2px;
    }
    #controls {
        position:absolute;
        right: 5px;
        top: 5px;
        z-index: 10;
    }
    #delete-control {
        position:absolute;
        right: 5px;
        bottom: 110px;
        z-index: 10;
    }
    @container (max-width: 1100px) {
        .group {
            flex-wrap: wrap;
        }
        #add {
            position: static;
            width: 100%;
            flex-wrap: wrap;
            overflow: visible;
            padding: 5px 0;
            background: none;
        }
        #controls {
            right: 3px;
            top: 3px;
        }
        #delete-control {
            bottom: auto;
            top: 40px;
        }
        #stats {
            flex-wrap: wrap;
        }
    }
    @media print {
        #add, #controls, #delete-control {
            display: none !important;
        }
        #stats {
            margin-top: 10px;
        }
    }`]

    /** @internal */
    static scopedElements = {
        "sl-button": SlButton,
        "sl-button-group": SlButtonGroup,
        "model-editor": ModelEditor,
        "sl-option": SlOption,
        "sl-select": SlSelect,
        "sl-icon": SlIcon,
        "sl-tooltip": SlTooltip,
        "sl-input": SlInput,
        "sl-icon-button": SlIconButton,
        "ref-select": AiWidgetsReferenceSelect
    }

    static options = {
        featureWidgetId: {type: "reference" as const, selector: "webwriter-feature-engineering", label: (widget: Labelled) => widget.msg("Feature source")},
        editMode: {
            type: "select" as const,
            label: (widget: Labelled) => widget.msg("Edit permissions"),
            options: [
                {value: "edit", label: (widget: Labelled) => widget.msg("Edit everything")},
                {value: "read", label: (widget: Labelled) => widget.msg("Read only")},
                {value: "layer", label: (widget: Labelled) => widget.msg("Layer properties only")},
                {value: "hidden", label: (widget: Labelled) => widget.msg("Hide widget")},
            ],
        },
        maxModelParameters: {type: Number, min: 1, max: 1000000, step: 100, label: (widget: Labelled) => widget.msg("Max model parameters")},
        maxLayerParameters: {type: Number, min: 1, max: 100000, step: 10, label: (widget: Labelled) => widget.msg("Max layer parameters")},
    }

    /** Delete removes the selected layer or connection. It has no button in the editor's drawer. */
    static actions = {
        deleteSelection: {label: (widget: Labelled) => widget.msg("Delete selected"), shortcut: ["Delete"], hidden: true},
    }

    static convertFrom = {
        ".json": "importDesign",
    }

    static convertTo = {
        "application/json": "exportDesign",
    }

    readonly localize = localizer(this, localeOptions);
    public readonly msg = this.localize.msg;

    #data = jsonData<{design?: unknown[]}>(this, {defaults: {}, changed: () => this.syncDesign()});
    #shortcuts = new Shortcuts(this);

    /**
     * The `id` of the `<webwriter-feature-engineering>` widget whose dataset this widget uses.
     */
    @property({ type: String, attribute: true, reflect: true })
    accessor featureWidgetId: string;

    /**
     * What students may change. "edit": everything. "layer": only layer settings (sizes, activation, loss), not the
     * layers, their wiring or input/output columns; a size that no longer fits the output blocks training until it is
     * fixed. "read": view only. "hidden": a one-line note replaces it.
     */
    @property({ type: String, attribute: true, reflect: true })
    accessor editMode: "edit"|"layer"|"read"|"hidden" = "edit";

    /**
     * The most trainable parameters the whole model may have; the training widget refuses a larger model. A whole number,
     * default 100000.
     */
    @property({ type: Number, attribute: true, reflect: true })
    accessor maxModelParameters: number = 100000;

    /**
     * The most trainable parameters one layer may have; a larger layer is invalid and blocks training. Linear: inputs ×
     * nodes + nodes. Convolution: kernel² × channels × kernels + kernels. Default 10000.
     */
    @property({ type: Number, attribute: true, reflect: true })
    accessor maxLayerParameters: number = 10000;

    /**
     * Whether a layer or connection is currently selected in the model editor.
     * Controls the visibility of the delete button.
     */
    @state()
    private accessor hasSelection = false;

    @query("#feature-select")
    private accessor refSelect: AiWidgetsReferenceSelect;

    /**
     * Reference to the current model editor canvas
     */
    @query("#model-editor")
    accessor currentCanvas: ModelEditor;

    /** The layers of the design that the editor shows. */
    @state()
    accessor layers: LayerState[] = [];

    /** The sizes of the features of the connected dataset. */
    @state()
    private accessor sizes: FeatureSizes | null = null;

    /**
     * Stores the state of the model editor as a json string
     */
    private lastDesign: string | null = null;

    get state() {
        const {design} = this.#data.get();
        return design ? JSON.stringify(design) : "";
    }

    private set state(value: string) {
        this.#data.set({design: JSON.parse(value)});
        this.lastDesign = value;
    }

    private get limits() {
        return {layer: this.maxLayerParameters, model: this.maxModelParameters};
    }

    constructor() {
        super();
        // Prevents the del hotkey from removing the widget
        this.addEventListener("keydown", (e) => {
            // Delete in a field of a layer edits the text
            const origin = e.composedPath()[0];
            if (origin instanceof HTMLInputElement || origin instanceof HTMLTextAreaElement)
                return;
            // With a selection the Delete shortcut removes it; it ignores a key that is already prevented
            if (e.key == "Delete" && !(this.editMode == "edit" && this.hasSelection)) {
                e.preventDefault();
                return false;
            }
        })
    }

    connectedCallback() {
        super.connectedCallback();
        this.syncDesign();
    }

    private syncDesign() {
        const value = this.state;
        if (value === this.lastDesign) return;
        this.lastDesign = value;
        this.layers = importLayers(value ? JSON.parse(value) : []);
    }

    /** Removes the selected layer or connection. Declines the key where the editor does not allow it. */
    deleteSelection() {
        if (this.editMode != "edit" || !this.hasSelection)
            return false;
        this.currentCanvas.removeSelectedNode();
    }

    /**
     * Zoom the canvas in
     */
    public zoomIn() {
        this.currentCanvas.zoomIn();
    }
    /**
     * Zoom the canvas out
     */
    public zoomOut() {
        this.currentCanvas.zoomOut();
    }
    /**
     * Reset the zoom of the canvas
     */
    public zoomReset() {
        this.currentCanvas.zoomReset();
    }

    /** Reads a JSON file with the layers of a design and returns the function that replaces the design. */
    async importDesign(file: File) {
        let value: unknown;
        try { value = JSON.parse(await file.text()); }
        catch { throw new Error(this.msg("The file is not valid JSON.")); }
        const layers = importLayers(value);
        if (layers.length === 0) throw new Error(this.msg("The file holds no model layers."));
        return () => {
            this.layers = layers;
            this.state = JSON.stringify(layers);
        };
    }

    /** The design as JSON: the layers with their settings and connections, or null for an empty design. */
    exportDesign() {
        if (this.layers.length === 0) return null;
        return new File([JSON.stringify(this.getModel(), null, 2)], "model-design.json", {type: "application/json"});
    }

    /**
     * Exports the current model design
     * @returns The model design
     */
    getModel() {
        return exportLayers(this.layers, this.sizes, this.limits);
    }

    /**
     * Called when the feature dataset source widget is changed.
     * @param e Contains e.detail.id for the new widget providing the dataset
     */
    private _handleRefChange(e: CustomEvent) {
        let that = this;
        let featuresElem = that.refSelect.getRefElement() as WebwriterFeatureEngineering | null;
        let datasetChangeListener = function () {
            const tensorDataset = featuresElem?.getDataset().tensorDataset;
            if (tensorDataset)
                that.sizes = featureSizes(tensorDataset);
        }

        if (e.detail.lastRef != null)
            e.detail.lastRef.removeEventListener("change", datasetChangeListener);

        that.featureWidgetId = e.detail.id;
        that.requestUpdate();
        featuresElem = (that.refSelect.getRefElement() as WebwriterFeatureEngineering | null)
        featuresElem?.addEventListener("change", datasetChangeListener);
        if (featuresElem?.isReady && featuresElem.isReady()) {
            datasetChangeListener()
        }
        this.syncDesign();
    }

    /**
     * Called when the selection inside the model editor changed
     */
    private _selectionChange(e: CustomEvent) {
        this.hasSelection = e.detail.selected;
    }

    /**
     * Called when the model design inside the model editor was changed
     * @param e 
     */
    private _editorChange(e: CustomEvent<{state: LayerState[]}>) {
        this.layers = e.detail.state;
        this.state = JSON.stringify(e.detail.state)
    }

    public render(): TemplateResult {
        const analysis = analyze(this.layers, this.sizes, this.limits);
        return html`
        <div id="content" style=${this.editMode == "hidden" ? "display:none" : ""}>
            <model-editor id="model-editor" part="editor" .layers=${this.layers} .sizes=${this.sizes} @modelchange=${this._editorChange} @selectionchange=${this._selectionChange} editmode=${this.editMode} modelparams=${this.maxModelParameters} layerparams=${this.maxLayerParameters}></model-editor>
            <div id="stats">
                <p>${this.msg("Number of Operations:")} <span id="numberNodes">${analysis.operations}</span></p>
                <p>${this.msg("Total Parameters:")} <span id="params">${analysis.parameters}</span></p>
            </div>
            <div id="add" style="display:${this.editMode == "edit" ? "" : "none"}">
                <div class="group">
                    <p>${this.msg("Add I/O Layer")}</p>
                    <sl-button @click=${() => this.currentCanvas.createLayer("input")}>${this.msg("Input")}</sl-button>
                    <sl-button @click=${() => this.currentCanvas.createLayer("output")}>${this.msg("Output")}</sl-button>
                </div>
                <div class="group">
                    <p>${this.msg("Add Trainable Layer")}</p>
                    <sl-button @click=${() => this.currentCanvas.createLayer("fcl")}>${this.msg("Linear")}</sl-button>
                    <sl-button @click=${() => this.currentCanvas.createLayer("conv")}>${this.msg("Convolution")}</sl-button>
                    <sl-button @click=${() => this.currentCanvas.createLayer("transposeconv")}>${this.msg("Transpose Convolution")}</sl-button>
                </div>
                <div class="group">
                    <p>${this.msg("Add misc. Layer")}</p>
                    <sl-button @click=${() => this.currentCanvas.createLayer("activation")}>${this.msg("Activation")}</sl-button>
                    <sl-button @click=${() => this.currentCanvas.createLayer("dropout")}>${this.msg("Dropout")}</sl-button>
                    <sl-button @click=${() => this.currentCanvas.createLayer("noise")}>${this.msg("Noise")}</sl-button>
                </div>
                <div class="group">
                    <p>${this.msg("Add Shaping Layer")}</p>
                    <sl-button @click=${() => this.currentCanvas.createLayer("flatten")}>${this.msg("Flatten")}</sl-button>
                    <sl-button @click=${() => this.currentCanvas.createLayer("concat")}>${this.msg("Concatenation")}</sl-button>
                    <sl-button @click=${() => this.currentCanvas.createLayer("reshape")}>${this.msg("Reshape")}</sl-button>
                </div>
                <div class="group">
                    <p>${this.msg("Add Combinational Layer")}</p>
                    <sl-button @click=${() => this.currentCanvas.createLayer("add")}>${this.msg("Addition")}</sl-button>
                    <sl-button @click=${() => this.currentCanvas.createLayer("attention")}>${this.msg("Attention")}</sl-button>
                </div>
            </div>
            <div id="controls">
                <sl-button @click=${() => this.zoomReset()}>${this.msg("Center View")}</sl-button>
                <sl-tooltip content=${this.msg("Zoom In")}><sl-button @click=${() => this.zoomIn()}>+</sl-button></sl-tooltip>
                <sl-tooltip content=${this.msg("Zoom Out")}><sl-button @click=${() => this.zoomOut()}>-</sl-button></sl-tooltip>
            </div>
            <div id="delete-control" style="display:${this.editMode == "edit" && this.hasSelection ? "" : "none"}">
                <sl-button variant="danger" @click=${() => this.currentCanvas.removeSelectedNode()}>${this.msg("Delete selected")}</sl-button>
            </div>
        </div>
        <p style=${this.editMode != "hidden" ? "display:none" : ""}>${this.msg("Model Design Widget hidden from students.")}</p>
        <div hidden>
            <ref-select id="feature-select" elementType="webwriter-feature-engineering" elemId=${this.featureWidgetId} typeName="Features" @refchange=${this._handleRefChange} ownerId=${this.id}></ref-select>
        </div>`
    }
}
