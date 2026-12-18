import SlProgressBar from "@shoelace-style/shoelace/dist/components/progress-bar/progress-bar.component.js";
import { css, html, TemplateResult } from 'lit';
import ClassTransformation from '../dataset/class';
import { OutputElement } from './inference-interfaces';

import type * as TF from "@tensorflow/tfjs";
import getTF from "../../model/tflib";
const tf = await getTF();

export class ClassTable extends OutputElement {
    static scopedElements = {
        "sl-progress-bar": SlProgressBar
    }

  static styles = css`
    :host {
      position: relative;
      display: inline-block;
      width: 100%;
    }
    table {
        width: 100%;
    }
    .class {
        width: 30px;
        text-align: start;
        font-weight: inherit;
    }
    canvas {
      background: white;
      border: 1px solid #ccc;
      touch-action: none;
      image-rendering: pixelated; /* Makes low-res canvas look better */
    }
  `;

  private table: TemplateResult;

  public async setTensor(tensor: TF.Tensor, transform: ClassTransformation) {
    let probs = tf.tidy(() => {
      return tensor.clipByValue(0,1).flatten().arraySync() as number[];
    })
    let entries: { prob: number; clazz: string }[] = [];
    let classes = transform.getClasses();
    for (let i = 0; i < classes.length; i++) {
        entries.push({prob: probs[i], clazz: classes[i]});
    }
    entries.sort((e1, e2) => e2.prob - e1.prob);
    entries = entries.slice(0, 10);

    let rows: TemplateResult[] = [];
    for (let e of entries) {
        const percent = (e.prob * 100).toFixed(1);
        rows.push(html`<tr><th class="class" scope="row">${e.clazz}</th><td><sl-progress-bar label=${e.clazz}
            value=${percent} title="${e.clazz} (${percent}%)"></sl-progress-bar></td></tr>`)
    }
    this.table = html`<table aria-label=${this.id.replace(/^out_/, "")}><tbody>${rows}</tbody></table>`
    this.requestUpdate();
  }

  render() {
    return html`${this.table}`;
  }
}
