import SlRange from "@shoelace-style/shoelace/dist/components/range/range.component.js";
import { css, html, TemplateResult } from 'lit';
import LinearTransformation from '../dataset/linear';
import { OutputElement } from './inference-interfaces';

import type * as TF from "@tensorflow/tfjs";


export class NumberInput extends OutputElement {
    static scopedElements = {
        "sl-range": SlRange
    }

  static styles = css`
    :host {
      position: relative;
      display: inline-grid;
      grid-template-columns: auto minmax(0, 1fr);
      gap: 0.5em;
      align-items: center;
      width: 100%;
    }
    sl-range {
        min-width: 0;
        --track-color-active: var(--sl-color-primary-600);
        --track-color-inactive: var(--sl-color-primary-100);
    }
  `;

  private input: TemplateResult;

  public async setTensor(tensor: TF.Tensor, transform: LinearTransformation) {
    const value = Number(await transform.inverse(tensor));
    const valueP = this.ownerDocument.createElement("span");
    valueP.innerText = value.toFixed(3);
    this.input = html`${valueP}<sl-range aria-label=${this.id.replace(/^in_/, "")} step="0.01" id="input" min=${transform.aggrigatedInformation.min} max=${transform.aggrigatedInformation.max} value=${value} @sl-input=${(e: Event) => valueP.innerText = (e.target as SlRange).value.toFixed(3)}></sl-range>`
    this.requestUpdate();
  }
  public async getTensor(transform: LinearTransformation) {
    let value = (this.shadowRoot!.getElementById("input") as SlRange).value;
    return transform.transform(String(value));
  }

  render() {
    return html`${this.input}`;
  }
}
