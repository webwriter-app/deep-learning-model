/// <reference types="mocha" />
import "mocha/mocha.js";
import { assert } from "chai";
import { getMochaConfig } from "@webwriter/build/test";
import "../src/widgets/webwriter-feature-engineering";
import "../src/widgets/webwriter-model-training";
import "../src/widgets/webwriter-model-designing";
import "../src/widgets/webwriter-model-prediction";
import "../src/widgets/webwriter-model-evaluation";
import { lossHistogram } from "../src/components/model-tests/loss-distribution";
import { ClassTable } from "../src/components/inference-fields/class-output";
import ClassTransformation from "../src/components/dataset/class";
import { DrawingCanvas } from "../src/components/inference-fields/image-input";
import { BadSamples } from "../src/components/model-tests/bad-samples";
import getTF from "../src/model/tflib";
import { Dataset, TransformedDataset } from "../src/model/dataset/dataset";
import LinearTransformation from "../src/components/dataset/linear";
import { block, dataOf, frame, modes, mounting, until } from "./helpers";

mocha.setup(getMochaConfig());
customElements.define("test-class-table", ClassTable);
customElements.define("test-drawing-canvas", DrawingCanvas);
customElements.define("test-bad-samples", BadSamples);

const tags = ["webwriter-feature-engineering", "webwriter-model-training", "webwriter-model-designing", "webwriter-model-prediction", "webwriter-model-evaluation"];
const layer = (id: number, type: string, extra = {}) =>
  ({ id, posX: 40 + id * 200, posY: 60, inputConnections: {}, type, valid: true, ...extra });
const design = () => [
  layer(1, "input", { select: "a" }),
  { ...layer(2, "fcl", { dim: 5 }), inputConnections: { input_1: { node: "1", input: "output_1" } } },
];

describe("sample transformation", () => {
  it("transforms each field once, fills partial caches and releases each tensor", async () => {
    const tf = await getTF();
    const before = tf.memory().numTensors;
    const data = new TransformedDataset(new Dataset([{x: "1", y: "2"}, {x: "3", y: "4"}]), {x: LinearTransformation, y: LinearTransformation}, {});
    const {x, y} = data.dataset.getSample(0);
    const calls: string[] = [];
    data.featureMaps.x.transform = data.featureMaps.y.transform = async value => {
      calls.push(value);
      return tf.scalar(Number(value));
    };
    const { inputs, outputs } = await data.getSampleAsInputsOutputs(0, new Set(["x"]), new Set(["x"]), true);
    assert.deepEqual(calls, [x]);
    assert.notStrictEqual(inputs.in_x, outputs.out_x);
    tf.dispose([inputs, outputs]);
    const both = await data.getSample(0, true);
    assert.deepEqual(calls, [x, y]);
    assert.deepEqual(Object.keys(both), ["x", "y"]);
    tf.dispose(Object.values(both));
    data.clearCache();
    const pending = data.getSample(0, true);
    data.clearCache();
    tf.dispose(Object.values(await pending));
    assert.deepEqual(calls, [x, y, x, y]);
    assert.equal(tf.memory().numTensors, before);
  });

  it("releases results that arrive after a different field failed", async () => {
    const tf = await getTF();
    const before = tf.memory().numTensors;
    const data = new TransformedDataset(new Dataset([{x: "1", y: "2"}, {x: "3", y: "4"}]), {x: LinearTransformation, y: LinearTransformation}, {});
    data.featureMaps.x.transform = async () => { throw new Error("bad field"); };
    data.featureMaps.y.transform = async () => { await Promise.resolve(); return tf.scalar(2); };
    let message = "";
    try { await data.getSample(0, true); } catch (error) { message = (error as Error).message; }
    assert.equal(message, "bad field");
    assert.equal(tf.memory().numTensors, before);
  });
});

describe("loss distribution", () => {
  it("counts the maximum once, including a constant loss and an empty test set", () => {
    assert.deepEqual(lossHistogram([0, 1, 2, 3, 4, 5], "en").bins, [1, 1, 1, 1, 2]);
    assert.deepEqual(lossHistogram([1.5, 1.5], "de"), { labels: ["1,5"], bins: [2] });
    assert.deepEqual(lossHistogram([], "en"), { labels: [], bins: [] });
  });
});

for (const mode of modes) {
  describe(`presentation (${mode} mode)`, function () {
    this.timeout(40000);
    const m = mounting(mode);
    let wrapper: HTMLElement;
    before(async function () {
      m.start();
      await Promise.all(tags.map((tag) => customElements.whenDefined(tag)));
      wrapper = document.createElement("div");
      wrapper.style.cssText = "width:300px;--ww-text-color:rgb(10, 20, 30);--ww-font-family:monospace;--ww-theme-accent-1:rgb(1, 2, 3);--ww-theme-accent-2:rgb(4, 5, 6)";
      m.host.append(wrapper);
    });
    after(() => m.stop());

    const mount = (html: string) => {
      wrapper.insertAdjacentHTML("beforeend", html);
      const widget = wrapper.lastElementChild as any;
      if (mode === "edit") widget.setAttribute("contenteditable", "");
      return widget;
    };

    it("labels the dataset preview and announces only columns with values", async function () {
      const samples = [{ x: "1" }, { x: "2" }];
      const fieldProps = { x: { type: "Number Encoding", settings: null } };
      const features = mount(`<webwriter-feature-engineering>${block({ samples, fieldProps })}</webwriter-feature-engineering>`);
      const preview = () => features.shadowRoot.querySelector(".props table");
      await until(() => preview()?.tBodies[0].rows.length === 2, "dataset preview");
      const check = (names: string[]) => {
        const table = preview();
        assert.equal(table.getAttribute("aria-label"), "x");
        assert.deepEqual([...table.querySelectorAll('thead tr th[scope="col"]')].map(cell => cell.textContent), names);
        for (const row of table.tBodies[0].rows) assert.lengthOf(row.cells, names.length);
      };
      check(["x", "Tensor"]);
      features.fieldProps = { x: { type: "Ignore", settings: null } };
      await features.updateComplete;
      check(["x"]);
      features.remove();
    });

    it("exposes the class and its probability for a single possible outcome", async function () {
      const tf = await getTF();
      const view = mount('<test-class-table id="out_species"></test-class-table>');
      const value = tf.tensor2d([[0.75]]);
      try {
        await view.setTensor(value, new ClassTransformation(["fox"], { type: "one-hot" }));
        await view.updateComplete;
        const table = view.shadowRoot.querySelector('table[aria-label="species"]');
        assert.equal(table.querySelector('th[scope="row"]').textContent, "fox");
        const bar = table.querySelector("sl-progress-bar");
        assert.equal(bar.label, "fox");
        assert.equal(bar.value, 75);
      } finally {
        value.dispose();
        view.remove();
      }
    });

    it("exposes only the selected metrics, with matching epoch numbers on the chart and its table", async function () {
      const trainer = mount("<webwriter-model-training></webwriter-model-training>");
      await trainer.updateComplete;
      const metrics = trainer.shadowRoot.querySelector("#metrics");
      trainer.losses = {Training_Loss: [2, 1], Validation_Loss: [3, 2], Training_Accuracy: [0.2, 0.3]};
      metrics.value = ["Loss"];
      trainer.updateGraph();
      const table = () => trainer.shadowRoot.querySelector("#metric-values table");
      assert.deepEqual(trainer.chart.chart.data.labels, [1, 2]);
      assert.equal(table().caption.textContent, "Training Metrics");
      assert.lengthOf(table().tHead.rows[0].cells, 3);
      assert.equal(table().tBodies[0].rows[1].cells[2].textContent, "2");
      assert.notInclude(table().textContent, "Accuracy");
      metrics.value = [];
      trainer.updateGraph();
      assert.isNull(table());
      trainer.remove();
    });

    it("redraws canvas colors on theme changes and releases its chart when detached", async function () {
      const trainer = mount("<webwriter-model-training></webwriter-model-training>");
      await trainer.updateComplete;
      const chart = trainer.chart.chart;
      trainer.style.setProperty("--ww-text-color", "rgb(120, 35, 40)");
      trainer.ownerDocument.dispatchEvent(new Event("ww-themechange"));
      assert.equal(chart.options.color, "rgb(120, 35, 40)");
      trainer.remove();
      assert.isNull(chart.canvas);
      wrapper.append(trainer);
      await trainer.updateComplete;
      assert.isTrue(trainer.chart.chart.canvas.isConnected);
      trainer.remove();
    });

    it("selects only held-out samples and releases them if a prediction widget is removed", async function () {
      const prediction = mount("<webwriter-model-prediction></webwriter-model-prediction>");
      await prediction.updateComplete;
      const requested: number[] = [];
      let released = 0;
      const tensorDataset = {
        featureMaps: { x: {} },
        async getSample(id: number) {
          requested.push(id);
          return { x: { dispose() { released++; } } };
        }
      };
      prediction.model = { inputNames: ["in_x"], outputNames: [], dispose() {} };
      prediction.features.source = { getDataset: () => ({
        rawDataset: { validationEnd: 7, length: () => 8 }, tensorDataset
      }), removeEventListener() {} };
      prediction.fillWithRandomSample();
      prediction.remove();
      await Promise.resolve();
      assert.deepEqual(requested, [7]);
      assert.equal(released, 1);
    });

    it("pauses prediction until both the input and output encodings are restored", async function () {
      const samples = [{ x: "1", y: "2" }, { x: "3", y: "4" }];
      const encoding = { type: "Number Encoding", settings: null };
      const fieldProps = { x: encoding, y: encoding };
      const features = mount(`<webwriter-feature-engineering id="features-${mode}">${block({ samples, fieldProps })}</webwriter-feature-engineering>`);
      await until(() => features.isReady(), "encoded samples");
      const prediction = mount(`<webwriter-model-prediction featurewidgetid="${features.id}"></webwriter-model-prediction>`);
      await prediction.updateComplete;
      const root = prediction.shadowRoot;
      const predicted = () => root.querySelector("#out_y")?.shadowRoot.querySelector("sl-range");
      let calls = 0;
      prediction.model = {
        inputNames: ["in_x"], outputNames: ["out_y"], dispose() {},
        predict([value]: any[]) { calls++; return value.clone(); }
      };
      await prediction.featuresChanged();
      await until(predicted, "initial prediction");
      assert.isNull(root.querySelector("#out_y").shadowRoot.querySelector("table"));
      assert.isNull(root.querySelector("#in_x").shadowRoot.querySelector("table"));
      const source = features.querySelector('script[slot="data"]');
      for (const key of ["x", "y"]) {
        source.textContent = JSON.stringify({ samples, fieldProps: { ...fieldProps, [key]: { type: "Ignore", settings: null } } });
        await until(() => root.querySelector('[role="status"]'), `missing ${key}`);
        assert.isNull(root.querySelector("#inputs, #outputs"));
        assert.isTrue(root.querySelector("#top sl-button").disabled);
        const before = calls;
        features.getDataset().tensorDataset.getSample = () => assert.fail("requested an incompatible sample");
        await prediction.fillWithSample(0);
        await prediction.runPrediction();
        assert.equal(calls, before);
        source.textContent = JSON.stringify({ samples, fieldProps });
        await until(predicted, `prediction after restoring ${key}`);
        assert.isAbove(calls, before);
        assert.isFalse(root.querySelector("#top sl-button").disabled);
      }
      prediction.remove();
      features.remove();
    });

    it("follows a drawer reference across insertion, undo, removal and reconnection", async function () {
      const prediction = mount(`<webwriter-model-prediction modelwidgetid="train-${mode}"></webwriter-model-prediction>`);
      await prediction.updateComplete;
      assert.isNull(prediction.shadowRoot.querySelector("ref-select"));
      const select = () => prediction.shadowRoot.querySelector("#epoch-select");
      assert.isNull(select());
      const training = mount(`<webwriter-model-training id="train-${mode}"></webwriter-model-training>`);
      training.getAvailableModels = () => ["best", "epoch-1"];
      await until(() => select()?.querySelectorAll("sl-option").length === 2, "training inserted");
      training.id = "different";
      await until(() => !select(), "source id changed");
      training.id = `train-${mode}`;
      await until(select, "restored source");
      prediction.remove();
      training.getAvailableModels = () => ["best"];
      wrapper.append(prediction);
      await until(() => select()?.querySelectorAll("sl-option").length === 1, "reconnected");
      training.getAvailableModels = () => ["best", "epoch-2"];
      training.dispatchEvent(new CustomEvent("finished"));
      await until(() => select()?.querySelectorAll("sl-option").length === 2, "new checkpoint");
      training.remove();
      await until(() => !select(), "source removed");
      prediction.remove();
    });

    it("every widget fits 300 px and is limited to 2100 px", async function () {
      for (const tag of tags) {
        const widget = mount(`<${tag}></${tag}>`);
        await until(() => widget.hasUpdated, `${tag} rendered`);
        await frame();
        const style = getComputedStyle(widget);
        assert.equal(style.display, "block", `${tag} is a block`);
        assert.equal(style.maxWidth, "2100px", `${tag} max-width`);
        assert.isAtMost(widget.scrollWidth, 300, `${tag} does not overflow at 300 px`);
        assert.isAtMost(widget.getBoundingClientRect().width, 300, `${tag} width`);
      }
    });

    it("text takes the color and the font of the theme", async function () {
      const training = mount(`<webwriter-model-training></webwriter-model-training>`);
      await until(() => training.hasUpdated, "rendered");
      const style = getComputedStyle(training);
      assert.equal(style.color, "rgb(10, 20, 30)", "host color");
      assert.include(style.fontFamily, "monospace", "host font");
      assert.equal(getComputedStyle(training.shadowRoot.querySelector("#error")).fontFamily, style.fontFamily, "inner font follows");
    });

    it("wires and selection use the accent colors", async function () {
      const modeled = mount(`<webwriter-model-designing>${block({ design: design() })}</webwriter-model-designing>`);
      const editor = () => modeled.currentCanvas;
      await until(() => editor()?.shadowRoot?.querySelector("ww-path"), "a wire");
      const path = editor().shadowRoot.querySelector("ww-path");
      assert.equal(getComputedStyle(path).stroke, "rgb(1, 2, 3)", "wire");
      path.setAttribute("selected", "");
      assert.equal(getComputedStyle(path).stroke, "rgb(4, 5, 6)", "selected wire");
      if (mode === "edit") assert.equal(getComputedStyle(modeled.shadowRoot.querySelector("#add")).position, "static", "the tool bar moves below the canvas at 300 px");
    });

    it("a touch drag moves a layer, and a tap on a port is a target of at least 24 px", async function () {
      const modeled = mount(`<webwriter-model-designing>${block({ design: design() })}</webwriter-model-designing>`);
      const editor = () => modeled.currentCanvas;
      await until(() => editor()?.shadowRoot?.querySelectorAll("ww-node").length === 2, "two nodes");
      const port = editor().shadowRoot.querySelector(".port").getBoundingClientRect();
      assert.isAtLeast(port.width, 24, "port width");
      assert.isAtLeast(port.height, 24, "port height");
      if (mode !== "edit") return;
      const target = editor().shadowRoot.querySelectorAll("ww-node")[1].querySelector(".content p");
      const box = target.getBoundingClientRect();
      const at = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
      const send = (type: string, x: number, y: number) => target.dispatchEvent(new PointerEvent(type, { bubbles: true, composed: true, cancelable: true, pointerId: 11, pointerType: "touch", button: 0, isPrimary: true, clientX: x, clientY: y }));
      const startX = dataOf(modeled).design?.[1]?.posX ?? 440;
      send("pointerdown", at.x, at.y);
      send("pointermove", at.x + 8, at.y + 8);
      await frame();
      send("pointermove", at.x + 50, at.y + 20);
      await frame();
      send("pointerup", at.x + 50, at.y + 20);
      await until(() => modeled.layers[1].posX > startX + 20, "the layer moved by touch");
    });

    it("the keyboard selects a layer, moves it with the arrow keys and deletes it with Delete", async function () {
      const modeled = mount(`<webwriter-model-designing>${block({ design: design() })}</webwriter-model-designing>`);
      const editor = () => modeled.currentCanvas;
      await until(() => editor()?.shadowRoot?.querySelectorAll("ww-node").length === 2, "two nodes");
      if (mode !== "edit") return;
      const node = editor().shadowRoot.querySelectorAll("ww-node")[1] as HTMLElement;
      assert.isAtLeast(node.tabIndex, 0, "a layer is a tab stop");
      node.focus();
      const press = (key: string) => node.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, composed: true, cancelable: true }));
      press(" ");
      await until(() => modeled.hasSelection, "the layer is selected by the space key");
      const startX = modeled.layers[1].posX;
      press("ArrowRight");
      node.dispatchEvent(new KeyboardEvent("keyup", { key: "ArrowRight", bubbles: true, composed: true }));
      await until(() => modeled.layers[1].posX > startX, "the layer moved by arrow key");
      press("Delete");
      await until(() => modeled.layers.length === 1, "the layer is deleted by the Delete key");
    });

    it("the editing mode option and the design are stored in the document", async function () {
      const modeled = mount(`<webwriter-model-designing editmode="read">${block({ design: design() })}</webwriter-model-designing>`);
      await until(() => modeled.hasUpdated, "rendered");
      assert.equal(modeled.editMode, "read", "the attribute sets the option");
      modeled.editMode = "hidden";
      await modeled.updateComplete;
      assert.equal(modeled.getAttribute("editmode"), "hidden", "the option is reflected");
      assert.equal(dataOf(modeled).design.length, 2, "the design stays in the data block");
    });

    it("shows six worst samples in model order and releases tensors after presenting each output", async function () {
      const tf = await getTF();
      const before = tf.memory().numTensors;
      const view = mount("<test-bad-samples></test-bad-samples>");
      const feature = {
        renderTransformedValue: String,
        async renderPredictionDifference(prediction: any, actual: any) {
          await Promise.resolve();
          return (await prediction.data())[0] - (await actual.data())[0];
        }
      };
      view.rawDataset = { validationEnd: 2, length: () => 11, getSample: (id: number) => ({ a: id, b: 2 }) };
      const requests: number[] = [];
      view.tensorDataset = {
        featureMaps: { a: feature, b: feature, first: feature, second: feature },
        async getSample(id: number) {
          requests.push(id);
          return { b: tf.tensor1d([2]), a: tf.tensor1d([id]), first: tf.zeros([1]), second: tf.zeros([1]) };
        }
      };
      view.model = {
        inputNames: ["in_a", "in_b"], outputNames: ["out_first", "out_second"],
        predict: ([a, b]: any[]) => [a.clone(), b.clone()]
      };
      await until(() => view.shadowRoot.querySelectorAll("tbody tr").length === 6, "six worst rows");
      const cells = [...view.shadowRoot.querySelectorAll("tbody tr:first-child td")].map(cell => cell.textContent.trim());
      assert.deepEqual(cells, ["10", "2", "10", "2", "12.000"]);
      assert.deepEqual(requests, [2, 3, 4, 5, 6, 7, 8, 9, 10]);
      assert.equal(tf.memory().numTensors, before);
      view.remove();
    });

    it("disposes a pending sample on removal without invoking the old model", async function () {
      const tf = await getTF();
      const before = tf.memory().numTensors;
      const view = mount("<test-bad-samples></test-bad-samples>");
      let finish: (value: unknown) => void;
      let predictions = 0;
      view.rawDataset = { validationEnd: 0, length: () => 1 };
      view.tensorDataset = { getSample: () => new Promise(resolve => { finish = resolve; }) };
      view.model = { inputNames: [], outputNames: [], predict() { predictions++; return []; } };
      await view.updateComplete;
      view.remove();
      finish!({ a: tf.ones([1]) });
      await frame();
      assert.equal(predictions, 0);
      assert.equal(tf.memory().numTensors, before);
    });

    it("preserves non-square and color samples and treats a blank drawing as zero ink", async function () {
      const tf = await getTF();
      const pad = mount('<test-drawing-canvas width="3" height="2" id="in_digit"></test-drawing-canvas>');
      await pad.updateComplete;
      const empty = await pad.getTensor();
      assert.deepEqual(empty.shape, [2, 3, 1]);
      assert.deepEqual(Array.from(await empty.data()), [0, 0, 0, 0, 0, 0]);
      const rgb = tf.tensor3d([1, 0, 0, 0, 1, 0], [1, 2, 3]);
      await pad.setTensor(rgb);
      pad.requestUpdate();
      await pad.updateComplete;
      const colors = await pad.getTensor();
      assert.deepEqual(colors.arraySync(), rgb.arraySync());
      assert.equal(pad.shadowRoot.querySelector("canvas").getAttribute("aria-label"), "digit");
      const ink = tf.tensor3d([0, 1, 1, 0, 0, 1], [2, 3, 1]);
      await pad.setTensor(ink);
      const restored = await pad.getTensor();
      assert.deepEqual(restored.arraySync(), ink.arraySync());
      tf.dispose([empty, rgb, colors, ink, restored]);
      pad.remove();
    });

    it("the drawing area draws with a touch pointer and stays still without one", async function () {
      const pad: any = mount(`<test-drawing-canvas></test-drawing-canvas>`);
      await until(() => pad.hasUpdated && pad.shadowRoot.querySelector("canvas") && pad.width, "pad");
      const canvas: HTMLCanvasElement = pad.shadowRoot.querySelector("canvas");
      const ink = () => canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data.some((v, i) => i % 4 === 3 && v > 0);
      assert.isFalse(ink(), "empty at first");
      const box = canvas.getBoundingClientRect();
      const send = (type: string, x: number, y: number) => canvas.dispatchEvent(new PointerEvent(type, { bubbles: true, composed: true, cancelable: true, pointerId: 5, pointerType: "touch", isPrimary: true, clientX: box.left + x, clientY: box.top + y }));
      send("pointermove", 20, 20);
      assert.isFalse(ink(), "a move without a press draws nothing");
      send("pointerdown", 20, 20);
      send("pointermove", 80, 80);
      send("pointermove", 120, 90);
      send("pointerup", 120, 90);
      assert.isTrue(ink(), "the stroke is drawn");
      const contents = canvas.toDataURL();
      pad.requestUpdate();
      await pad.updateComplete;
      assert.equal(canvas.toDataURL(), contents, "a render does not erase the stroke");
      send("pointerdown", 50, 50);
      send("lostpointercapture", 50, 50);
      const released = canvas.toDataURL();
      send("pointermove", 120, 130);
      assert.equal(canvas.toDataURL(), released, "capture loss ends the stroke");
      assert.equal(getComputedStyle(canvas).touchAction, "none", "only the canvas takes the touch");
      assert.notEqual(getComputedStyle(pad).touchAction, "none", "the host leaves scrolling alone");
    });
  });
}

mocha.run();
