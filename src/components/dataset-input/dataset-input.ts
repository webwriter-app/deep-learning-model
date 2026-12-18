import { widgetMsg } from "@webwriter/lit/localize";
import { html } from "lit";

import { LitElementWw } from "@webwriter/lit";
import { state } from "lit/decorators.js";
import { fitsTable } from "../../model/dataset/table";

import SlButton from "@shoelace-style/shoelace/dist/components/button/button.component.js";
import SlCheckbox from "@shoelace-style/shoelace/dist/components/checkbox/checkbox.component.js";
import SlIcon from "@shoelace-style/shoelace/dist/components/icon/icon.component.js";
import SlInput from "@shoelace-style/shoelace/dist/components/input/input.component.js";
import "@webwriter/lit/shoelace.css";

import styles from "./dataset-input.styles";

import file from "@tabler/icons/outline/file.svg";

export class DatasetInput extends LitElementWw {
  private readonly msg = widgetMsg(this);

  /** The custom elements that the template of this component uses. */
  static get scopedElements() {
    return {
      "sl-checkbox": SlCheckbox,
      "sl-input": SlInput,
      "sl-icon": SlIcon,
      "sl-button": SlButton,
    };
  }

  static styles = [styles];

  render() {
    return html` <div
      class="overlay"
      style="display: flex;
      flex-direction: column;"
    >
      <sl-button
        variant="default"
        class="select"
        @click=${this.triggerFileInput}
        @dragover=${this.handleDragOverFileInputArea}
        @drop=${this.handleDropOnFileInputArea}
      >
        <sl-icon slot="prefix" src=${file}></sl-icon>
        ${this.msg("Select Dataset")}
      </sl-button>
      <input id="fileInput" type="file" accept=".csv,.json,.parquet,text/csv,application/json,text/json"
        @change=${this.handleFileInput} hidden />
      ${this.error ? html`<p role="alert">${this.error}</p>` : null}
    </div>`;
  }

  private recursiveFlatten(obj: any, name: string | null): any {
    if (obj == null)
      return null;
    if (obj.constructor == null || obj.constructor.name != "Object")
      return obj;

    let out: Record<string, any> = {};
    for (let field in obj) {
      let flattenedField = this.recursiveFlatten(obj[field], field);
      if (flattenedField == null)
        continue;
      if (flattenedField.constructor != null && flattenedField.constructor.name == "Object") {
        for (let flat in flattenedField) {
          out[name ? name + "_" + flat : flat] = flattenedField[flat];
        }
      } else {
        out[name ? name + "_" + field : field] = flattenedField;
      }
    }
    return out;
  }
  

  async readParquetFile(file: File) {
    const { parquetMetadataAsync, parquetReadObjects } = await import("hyparquet");
    const buffer = await file.arrayBuffer();
    const metadata = await parquetMetadataAsync(buffer);
    const columns = metadata.row_groups[0]?.columns.length ?? 0;
    if (!fitsTable(Number(metadata.num_rows), columns)) throw new Error("Dataset exceeds the table limit");
    const data = await parquetReadObjects({ file: buffer, metadata, utf8: false });
    return data.map(entry => this.recursiveFlatten(entry, null));
  }

  triggerFileInput() {
    this.shadowRoot?.getElementById("fileInput")?.click();
  }

  /**
   * Handles the drag over event for the file input area.
   * @param e - The drag event.
   */
  handleDragOverFileInputArea(e: DragEvent) {
    e.preventDefault();
    e.stopPropagation();
  }

  /**
   * Handles the drop event on the file input area.
   *
   * @param e - The drag event.
   */
  handleDropOnFileInputArea(e: DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    const files = e.dataTransfer?.files;
    if (files && files.length > 0) {
      this.handleFile(files[0]);
    }
  }

  /**
   * Handles the file input event.
   *
   * @param e - The event object.
   */
  handleFileInput(e: Event) {
    const fileInput = e.target as HTMLInputElement;
    const file = fileInput.files?.[0];
    if (file) {
      fileInput.value = "";
      void this.handleFile(file);
    }
  }

  @state() private accessor error = "";
  private request = 0;
  prepare!: (file: File, input: DatasetInput) => Promise<() => void>;

  disconnectedCallback() {
    this.request++;
    super.disconnectedCallback();
  }

  /** The drawer and the in-widget picker validate files with the same import methods. */
  async handleFile(file: File) {
    const request = ++this.request;
    this.error = "";
    try {
      const apply = await this.prepare(file, this);
      if (request === this.request && this.isConnected) apply();
    } catch (error) {
      if (request === this.request && this.isConnected) this.error = (error as Error).message;
    }
  }
}
