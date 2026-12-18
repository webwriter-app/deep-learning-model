import { widgetMsg } from "@webwriter/lit/localize";
import { css, html } from "lit";
import { query } from "lit/decorators.js";
import type * as TF from "@tensorflow/tfjs";
import { imagePixels } from "../dataset/image-pixels";
import { OutputElement } from "./inference-interfaces";

export class TensorImage extends OutputElement {
  private readonly msg = widgetMsg(this);
  @query("canvas") accessor image: HTMLCanvasElement;

  static styles = css`
    :host { display: block; min-width: 0; max-width: 100%; }
    canvas {
      box-sizing: border-box;
      max-width: 100%;
      height: auto;
      background: white;
      border: 1px solid var(--sl-color-neutral-500);
      image-rendering: pixelated;
    }
  `;

  async setTensor(tensor: TF.Tensor) {
    const pixels = imagePixels(tensor);
    const canvas = this.image;
    canvas.width = pixels.width;
    canvas.height = pixels.height;
    canvas.style.width = `${200 * pixels.width / Math.max(pixels.width, pixels.height)}px`;
    canvas.getContext("2d")!.putImageData(pixels, 0, 0);
  }

  render() {
    return html`<canvas role="img" aria-label=${this.id.replace(/^out_/, "") || this.msg("Tensor")}></canvas>`;
  }
}
