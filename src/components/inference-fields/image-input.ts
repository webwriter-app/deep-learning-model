import { widgetMsg } from "@webwriter/lit/localize";
import SlButton from "@shoelace-style/shoelace/dist/components/button/button.component.js";
import { css, html } from "lit";
import { property, query } from "lit/decorators.js";
import type * as TF from "@tensorflow/tfjs";
import getTF from "../../model/tflib";
import { imagePixels } from "../dataset/image-pixels";
import { InputElement } from "./inference-interfaces";

const tf = await getTF();
type Point = { x: number; y: number };

export class DrawingCanvas extends InputElement {
  private readonly msg = widgetMsg(this);
  static scopedElements = { "sl-button": SlButton };

  @property({ type: Number }) accessor width = 20;
  @property({ type: Number }) accessor height = 20;
  @property({ type: Number }) accessor channels = 1;
  @query("canvas") accessor canvas: HTMLCanvasElement;
  private stroke?: Point & { pointerId: number };
  private revision = 0;

  static styles = css`
    :host {
      display: inline-grid;
      justify-items: start;
      gap: .25rem;
      min-width: 0;
      max-width: 100%;
    }
    canvas {
      box-sizing: border-box;
      max-width: 100%;
      height: auto;
      background: white;
      border: 1px solid var(--sl-color-neutral-500);
      touch-action: none;
      image-rendering: pixelated;
    }
    @media print { sl-button { display: none; } }
  `;

  disconnectedCallback() {
    this.stroke = undefined;
    this.revision++;
    super.disconnectedCallback();
  }

  private context() {
    return this.canvas.getContext("2d", { willReadFrequently: true })!;
  }

  private position(event: PointerEvent): Point {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * this.width / rect.width,
      y: (event.clientY - rect.top) * this.height / rect.height,
    };
  }

  private start(event: PointerEvent) {
    if (this.stroke || event.button !== 0) return;
    try { this.canvas.setPointerCapture(event.pointerId); } catch { /* The pointer can already be released. */ }
    this.revision++;
    this.stroke = { pointerId: event.pointerId, ...this.position(event) };
    const ctx = this.context();
    ctx.beginPath();
    ctx.arc(this.stroke.x, this.stroke.y, 1, 0, Math.PI * 2);
    ctx.fill();
  }

  private move(event: PointerEvent) {
    if (this.stroke?.pointerId !== event.pointerId) return;
    const next = this.position(event);
    const ctx = this.context();
    ctx.beginPath();
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.moveTo(this.stroke.x, this.stroke.y);
    ctx.lineTo(next.x, next.y);
    ctx.stroke();
    this.stroke = { ...next, pointerId: event.pointerId };
  }

  private end(event: PointerEvent) {
    if (this.stroke?.pointerId === event.pointerId) this.stroke = undefined;
  }

  clear() {
    this.revision++;
    this.stroke = undefined;
    this.context().clearRect(0, 0, this.width, this.height);
  }

  async getTensor(): Promise<TF.Tensor3D> {
    const { width, height, channels } = this;
    const { data } = this.context().getImageData(0, 0, width, height);
    const values = new Float32Array(width * height * channels);
    for (let i = 0; i < width * height; i++) {
      const alpha = data[i * 4 + 3] / 255;
      if (channels === 1) {
        // Transparent pixels are blank, and black strokes have an ink density of one.
        values[i] = alpha * (1 - (data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2]) / (3 * 255));
      } else {
        for (let c = 0; c < 3; c++) values[i * channels + c] = alpha * data[i * 4 + c] / 255 + (1 - alpha);
      }
    }
    return tf.tensor3d(values, [height, width, channels]);
  }

  async setTensor(tensor: TF.Tensor) {
    const pixels = imagePixels(tensor, true);
    const revision = ++this.revision;
    this.stroke = undefined;
    this.width = pixels.width;
    this.height = pixels.height;
    this.channels = tensor.shape.at(-1) === 1 ? 1 : 3;
    await this.updateComplete;
    if (revision === this.revision) this.context().putImageData(pixels, 0, 0);
  }

  render() {
    // Bind only intrinsic dimensions so changing the locale never clears a drawing.
    const size = 200 * this.width / Math.max(this.width, this.height, 1);
    return html`<canvas role="img" aria-label=${this.id.replace(/^in_/, "") || this.msg("Input")}
        width=${this.width} height=${this.height} style=${`width: ${size}px`}
        @pointerdown=${this.start} @pointermove=${this.move} @pointerup=${this.end}
        @pointercancel=${this.end} @lostpointercapture=${this.end}></canvas>
      <sl-button size="small" @click=${this.clear}>${this.msg("Clear")}</sl-button>`;
  }
}
