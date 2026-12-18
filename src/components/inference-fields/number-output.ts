import SlRange from "@shoelace-style/shoelace/dist/components/range/range.component.js";
import { css, html, TemplateResult } from 'lit';
import LinearTransformation from '../dataset/linear';
import { OutputElement } from './inference-interfaces';

import type * as TF from "@tensorflow/tfjs";


export class NumberOutput extends OutputElement {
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
    this.input = html`${value.toFixed(3)}<sl-range aria-label=${this.id.replace(/^out_/, "")} min=${transform.aggrigatedInformation.min} max=${transform.aggrigatedInformation.max} value=${value} disabled></sl-range>`
    this.requestUpdate();
  }

  render() {
    return html`${this.input}`;
  }
}
