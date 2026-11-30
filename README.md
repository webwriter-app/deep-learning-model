<!-- webwriter:metadata:start -->
# Deep Learning Model (`@webwriter/deep-learning-model@2.2.0`)
[License: MIT](LICENSE) · Version 2.2.0 · `npm install @webwriter/deep-learning-model`

Explore and configure deep learning models through interactive visualizations.
<!-- webwriter:metadata:end -->

<!-- webwriter:manual:start -->
## Overview

Five widgets form the pipeline of a deep learning lesson. Place them in this order and give each a unique `id` (any name, such as `iris-data`); later widgets name earlier ones by `id`.

| Widget | Step | Attributes that link it |
| --- | --- | --- |
| `webwriter-feature-engineering` | Dataset and how each column becomes a tensor | – |
| `webwriter-model-designing` | Network of layers | `featurewidgetid` |
| `webwriter-model-training` | Training in the browser | `featurewidgetid`, `modelwidgetid` = the designing widget |
| `webwriter-model-prediction` | Trying the model on own inputs | `featurewidgetid`, `modelwidgetid` = the training widget |
| `webwriter-model-evaluation` | Results on the test samples | `featurewidgetid`, `modelwidgetid` = the training widget |

## Lessons

Prediction and evaluation show a model only after training has saved a checkpoint. Students usually train during the lesson; training in the editor stores the checkpoints in the document, so a lesson can start with a trained model. The samples are stored in the document too, so keep datasets small. About a tenth of the first `limit` rows become test samples, and training on few samples gives a weak model.

## Designing a model

A typical classifier: input layers (joined by `concat` if several) → `fcl` → `activation` `relu` → `fcl` with `dim` = number of classes → `activation` `Softmax` → `output` with `loss` `BCE`. For a number column, end with `fcl` `dim` 1 (no `Softmax`) and `MSE`. Flatten an image before an `fcl`; a `conv` with a stride makes it smaller first. A layer may have at most `maxlayerparameters` (default 10000): 784 pixels into 50 nodes (39250) is too many.

## Evaluation

Evaluation opens with no view, and no attribute selects one: students choose "Loss Distribution" or "Worst Samples", which lists up to 6 test samples with the largest error, the inputs encoded (numbers as 0–1) and the output as prediction and label. Training losses of a number column use its 0–1 values.
<!-- webwriter:manual:end -->

<!-- webwriter:reference:start -->
## Usage
Each widget is a custom element with a script and a stylesheet. From a CDN:

```html
<link href="https://cdn.jsdelivr.net/npm/@webwriter/deep-learning-model/dist/widgets/webwriter-feature-engineering.css" rel="stylesheet">
<script type="module" src="https://cdn.jsdelivr.net/npm/@webwriter/deep-learning-model/dist/widgets/webwriter-feature-engineering.js"></script>
<webwriter-feature-engineering></webwriter-feature-engineering>
```

With a bundler, run `npm install @webwriter/deep-learning-model` and import `@webwriter/deep-learning-model/widgets/webwriter-feature-engineering.js`.

## `WebwriterFeatureEngineering` (`<webwriter-feature-engineering>`)

The dataset step of a deep learning lesson: a table of samples and how each column becomes a tensor (number, class
or image encoding, or ignored). The designing, training, prediction and evaluation widgets name it by its `id`.
Without a data block, students load a CSV, JSON or Parquet file.

Conversions: a `table` (first row is the header) or a `.csv` or `.json` file (an array of objects) replaces the
dataset and sets every column to "Ignore"; the samples leave as a `table` or `text/csv`.

| Name (Attribute Name) | Type | Description | Default |
| :-- | :-- | :-- | :-- |
| `limit` | `number` | How many samples form the dataset: the first N rows of `samples`, shuffled anew on each load and split about 70 % training, 20 % validation, 10 % test. A whole number of at least 1; default 1000. | `1000` |
| `editmode` | `"edit"\|"feat"\|"read"\|"hidden"` | What students may change. "edit": everything. "feat": only encoding settings (scale, class type, image size, grayscale). "read": nothing; the table is shown. "hidden": nothing; a note replaces the table, so lesson text should not ask students to look at the samples. The data is used in every mode. | `"edit"` |

**Data block:** The samples and the encoding of each column.

<details>
<summary>JSON Schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://cdn.jsdelivr.net/npm/@webwriter/deep-learning-model@2/schemas/dataset.schema.json",
  "title": "Dataset",
  "description": "The data block of <webwriter-feature-engineering>: the samples and the encoding of each column.",
  "type": "object",
  "properties": {
    "samples": {
      "type": [
        "array",
        "null"
      ],
      "minItems": 1,
      "description": "The rows: objects of column name to value; the first row's keys are the columns. null: students load a file. Values: Number Encoding, a JSON number or its text such as \"5.1\" (no units, commas or leading zeros); Class Encoding, any text, or for multi-hot a JSON array or its text; Image Encoding, a PNG as base64 text or a base64 data URL (\"data:image/png;base64,…\"); Ignore, anything.",
      "items": {
        "type": "object"
      }
    },
    "fieldProps": {
      "type": "object",
      "description": "The encoding of each column by column name; every column needs an entry.",
      "additionalProperties": {
        "type": "object",
        "required": [
          "type"
        ],
        "properties": {
          "type": {
            "enum": [
              "Number Encoding",
              "Class Encoding",
              "Image Encoding",
              "Ignore"
            ],
            "description": "Number: one value, the column's smallest to largest value scaled onto 0–1; the values must not all be equal. Class: one entry per distinct value, sorted as text. Image: width × height × channels values from 0 to 1. Ignore: not available to layers. A column its encoding cannot read is left out, and layers that use it become invalid."
          },
          "settings": {
            "type": [
              "object",
              "null"
            ],
            "description": "Missing keys take their defaults; Ignore takes null.",
            "properties": {
              "type": {
                "enum": [
                  "linear",
                  "exp",
                  "quad",
                  "one-hot",
                  "multi-hot"
                ],
                "description": "Number: the curve applied to the 0–1 value, \"linear\" (default), or \"exp\" (logarithmic) or \"quad\" (square root), which spread small values apart for a column with a few very large values; any range works with all three. Class: \"one-hot\" (one class per row) or \"multi-hot\" (a list per row; the default when a value is a list)."
              },
              "width": {
                "type": "integer",
                "minimum": 0,
                "description": "Image: width in pixels the images are scaled to; 0 or missing: the first image's."
              },
              "height": {
                "type": "integer",
                "minimum": 0,
                "description": "Image: height in pixels; 0 or missing: the first image's."
              },
              "transform": {
                "enum": [
                  "identity",
                  "grayscale"
                ],
                "description": "Image: \"identity\" (default) keeps 3 color channels, \"grayscale\" gives 1."
              },
              "shema": {
                "enum": [
                  "binary",
                  "base64"
                ],
                "description": "Image: shown as the import format; no effect."
              }
            }
          }
        },
        "allOf": [
          {
            "if": {
              "properties": {
                "type": {
                  "const": "Number Encoding"
                }
              }
            },
            "then": {
              "properties": {
                "settings": {
                  "properties": {
                    "type": {
                      "enum": [
                        "linear",
                        "exp",
                        "quad"
                      ]
                    }
                  }
                }
              }
            }
          },
          {
            "if": {
              "properties": {
                "type": {
                  "const": "Class Encoding"
                }
              }
            },
            "then": {
              "properties": {
                "settings": {
                  "properties": {
                    "type": {
                      "enum": [
                        "one-hot",
                        "multi-hot"
                      ]
                    }
                  }
                }
              }
            }
          }
        ]
      }
    }
  },
  "dependentRequired": {
    "samples": [
      "fieldProps"
    ]
  },
  "examples": [
    {
      "samples": [
        {
          "kg": "4",
          "pet": "cat"
        },
        {
          "kg": "30",
          "pet": "dog"
        },
        {
          "kg": "12",
          "pet": "dog"
        }
      ],
      "fieldProps": {
        "kg": {
          "type": "Number Encoding",
          "settings": {
            "type": "linear"
          }
        },
        "pet": {
          "type": "Class Encoding",
          "settings": {
            "type": "one-hot"
          }
        }
      }
    }
  ]
}
```

</details>

**Events:**
- `change`: Fired when the dataset changes. Detail contains { dataset: Dataset, tensorDataset: TransformedDataset }

**CSS parts:**
- `table`: The table that shows the values of the selected column and their tensors.

**Methods:**
- `loadTable(fragment)`: Takes the first table of the fragment: the first row is the header. Declines a table without usable data.
- `toTable()`: The dataset as a table with the samples, or null without a dataset.
- `importCsv(file)`: Reads a CSV file with a header row and returns the function that replaces the dataset.
- `importJson(file)`: Reads a JSON file with an array of objects and returns the function that replaces the dataset.
- `exportCsv()`: The samples as CSV, or null without a dataset.
- `getDataset()`: Returns the current dataset in both raw and tensor form
- `isReady()`: Checks whether the dataset is ready to be used

**Other methods:** `deleteDataset()`

**Editing config:** `label: Feature Engineering` · `importFormats: .csv, text/csv, .json` · `exportFormats: text/csv`

## `WebwriterModelDesigning` (`<webwriter-model-designing>`)

The model step of a deep learning lesson: students build a neural network from layers and wire them on a canvas.
`featurewidgetid` names the `<webwriter-feature-engineering>` whose encoded columns the input and output layers
select. Each input layer takes one column (join several with a "concat" layer); the layer before an output must give
that column's size (the number of classes, or 1 for a number). An invalid layer blocks training.

Arrow keys move the selected layer, Enter on a port starts a connection, Delete removes the selection; on a touch
screen, tap a port and then another. Conversions: the design leaves and enters as a `.json` file
(`application/json`) that replaces the whole design.

| Name (Attribute Name) | Type | Description | Default |
| :-- | :-- | :-- | :-- |
| `editmode` | `"edit"\|"layer"\|"read"\|"hidden"` | What students may change. "edit": everything. "layer": only layer settings (sizes, activation, loss), not the layers, their wiring or input/output columns; a size that no longer fits the output blocks training until it is fixed. "read": view only. "hidden": a one-line note replaces it. | `"edit"` |
| `maxmodelparameters` | `number` | The most trainable parameters the whole model may have; the training widget refuses a larger model. A whole number, default 100000. | `100000` |
| `maxlayerparameters` | `number` | The most trainable parameters one layer may have; a larger layer is invalid and blocks training. Linear: inputs × nodes + nodes. Convolution: kernel² × channels × kernels + kernels. Default 10000. | `10000` |

**Shared attributes:** `featurewidgetid` (see Shared attributes).

**Data block:** The layers, their settings, positions and connections.

<details>
<summary>JSON Schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://cdn.jsdelivr.net/npm/@webwriter/deep-learning-model@2/schemas/design.schema.json",
  "title": "Model design",
  "description": "The data block of <webwriter-model-designing>: the layers of the network. Without it the canvas starts empty. The widget writes the layers sorted by id and renumbered from 1, with valid and dim recomputed.",
  "type": "object",
  "properties": {
    "design": {
      "type": "array",
      "description": "The layers. Entries without a known type are ignored.",
      "items": {
        "type": "object",
        "required": [
          "id",
          "type"
        ],
        "properties": {
          "id": {
            "type": "integer",
            "minimum": 1,
            "description": "Unique number of the layer; connections name it."
          },
          "type": {
            "enum": [
              "input",
              "output",
              "fcl",
              "conv",
              "transposeconv",
              "activation",
              "dropout",
              "noise",
              "flatten",
              "reshape",
              "concat",
              "add",
              "attention"
            ],
            "description": "input: one column, no input port. output: trains its input against a column; the input must have the column's size. fcl: linear (dense) layer. conv, transposeconv: 2D convolution (padding same) on an image shape; conv divides width and height by the stride, rounding up, transposeconv multiplies them. noise: Gaussian noise. concat: joins inputs along the last axis. add: sums inputs of equal shape. attention: ports query, key, value."
          },
          "posX": {
            "type": "number",
            "description": "Canvas position in pixels; space layers about 200 apart, left to right. Default 0."
          },
          "posY": {
            "type": "number",
            "description": "Canvas position in pixels. Default 0."
          },
          "inputConnections": {
            "type": "object",
            "description": "What feeds each input port, by port name: input_1, input_2, ….",
            "additionalProperties": {
              "type": "object",
              "required": [
                "node"
              ],
              "properties": {
                "node": {
                  "type": [
                    "string",
                    "integer"
                  ],
                  "description": "The id of the source layer, such as \"1\"."
                },
                "input": {
                  "type": "string",
                  "description": "\"output_1\", the source's output port."
                }
              }
            }
          },
          "select": {
            "type": "string",
            "description": "input, output: the name of a dataset column that is not Ignore."
          },
          "loss": {
            "enum": [
              "BCE",
              "MSE",
              "MAE",
              "Huber",
              "Difference",
              "WL",
              "CosDist"
            ],
            "description": "output: loss function, default \"MSE\". Use BCE after Softmax for a class column with any number of classes (there is no categorical cross-entropy), MSE for a number column. Never use WL: it weights the labels by the predictions instead of comparing them, so the model does not learn the column."
          },
          "dim": {
            "type": [
              "integer",
              "string",
              "array"
            ],
            "description": "fcl: number of nodes, 1–500, default 50. Other types: the computed output shape, which may be left out."
          },
          "kernel": {
            "type": [
              "string",
              "integer"
            ],
            "description": "conv, transposeconv: kernel size \"1\"–\"9\", default \"3\"."
          },
          "stride": {
            "type": [
              "string",
              "integer"
            ],
            "description": "conv, transposeconv: stride \"1\"–\"7\", default \"2\"."
          },
          "numkernels": {
            "type": [
              "string",
              "integer"
            ],
            "description": "conv: number of kernels \"1\"–\"10\"; transposeconv \"1\"–\"20\". Default \"4\"."
          },
          "act": {
            "enum": [
              "Identity",
              "relu",
              "tanh",
              "sigmoid",
              "Softmax",
              "normalize"
            ],
            "description": "activation: the function, default \"relu\"; normalize is layer normalization."
          },
          "rate": {
            "type": [
              "number",
              "string"
            ],
            "description": "dropout: share of values dropped in training, 0–1, default 0.1."
          },
          "strength": {
            "type": [
              "string",
              "number"
            ],
            "description": "noise: standard deviation, 0–1, default \"0.2\"."
          },
          "shape": {
            "type": "array",
            "items": {
              "type": [
                "string",
                "integer"
              ]
            },
            "description": "reshape: three dimensions, default [\"1\",\"1\",\"1\"]; \"0\" drops one. The product must equal the input's number of values."
          },
          "valid": {
            "type": "boolean",
            "description": "Computed on saving and ignored on reading, so it may be left out: false when the layer does not fit its input or has more than maxlayerparameters parameters."
          }
        }
      }
    }
  }
}
```

</details>

**Properties:**
- `currentCanvas`: Reference to the current model editor canvas
- `layers`: The layers of the design that the editor shows.

**CSS parts:**
- `editor`: The canvas with the layers and their connections.

**Methods:**
- `deleteSelection()`: Removes the selected layer or connection. Declines the key where the editor does not allow it.
- `zoomIn()`: Zoom the canvas in
- `zoomOut()`: Zoom the canvas out
- `zoomReset()`: Reset the zoom of the canvas
- `importDesign(file)`: Reads a JSON file with the layers of a design and returns the function that replaces the design.
- `exportDesign()`: The design as JSON: the layers with their settings and connections, or null for an empty design.
- `getModel()`: Exports the current model design

**Editing config:** `label: Model Designing` · `importFormats: .json` · `exportFormats: application/json`

## `WebwriterModelTraining` (`<webwriter-model-training>`)

The training step of a deep learning lesson: students pick optimizer, learning rate, batch size and epochs, train in
the browser and watch the loss curves. `featurewidgetid` names the `<webwriter-feature-engineering>`, `modelwidgetid`
the `<webwriter-model-designing>`. Training writes checkpoints to the data block for the prediction and evaluation
widgets; leave the block out when authoring.

The hyperparameters are not stored: each visit starts with Adam, learning rate 0.002, batch size 128 and 20 epochs.
Training refuses a design with an invalid layer or with more parameters than its `maxmodelparameters`.

Conversions: the history leaves as a `table` or `text/csv`, the best checkpoint (else the latest) as
`application/json`.

| Name (Attribute Name) | Type | Description | Default |
| :-- | :-- | :-- | :-- |
| `modelwidgetid` | `string` | The `id` of the `<webwriter-model-designing>` widget whose design is trained. | - |
| `cache` | `boolean` | Boolean attribute: present, the transformed samples stay in memory after the first epoch, which trains faster but uses more memory. Absent by default. | - |
| `currentbackend` | `"webgl" \| "cpu"` | Where TensorFlow.js trains: "webgl" (default) on the graphics card, "cpu" on the processor. When training on "webgl" fails, the widget switches to "cpu". | `"webgl"` |
| `editmode` | `"edit"\|"hidden"` | "edit": students train the model here. "hidden": a one-line note replaces it; the checkpoints already in its data block still serve the prediction and evaluation widgets, so train it in the editor first. | `"edit"` |

**Shared attributes:** `featurewidgetid` (see Shared attributes).

**Data block:** The checkpoints that training saved.

<details>
<summary>JSON Schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://cdn.jsdelivr.net/npm/@webwriter/deep-learning-model@2/schemas/checkpoints.schema.json",
  "title": "Training checkpoints",
  "description": "The data block of <webwriter-model-training>: the checkpoints that training saved. Reset deletes them all.",
  "type": "object",
  "properties": {
    "modelVersions": {
      "type": "object",
      "description": "Checkpoints by name, which prediction and evaluation load: \"best\", saved whenever the validation loss reaches a new low since the widget loaded, and \"epoch-N\", saved when a training run ends at epoch N.",
      "additionalProperties": {
        "type": "string",
        "description": "A TensorFlow.js model as JSON text, {\"modelTopology\":…,\"weightSpecs\":[…],\"weightData\":\"<weights as hex>\"}, or that text as a base64 data URL (\"data:application/json;base64,…\")."
      }
    }
  }
}
```

</details>

**Signals:**
- `history` (table): The metrics per epoch, one row each: columns "epoch", "Training Loss", "Validation Loss" and the other metrics. Empty before the first epoch and after a reset; not stored, so it covers training since the widget loaded.
- `loss` (number): The validation loss of the latest epoch, or null before the first one.

**Properties:**
- `signals`: Published for other widgets: the metrics per epoch and the latest validation loss.

**Events:**
- `finished`: Fired when the training process has finished.
- `epoch`: Fired after each epoch during training.

**CSS parts:**
- `chart`: The chart of the training metrics.

**Methods:**
- `toTable()`: The history as a table, or null before the first epoch.
- `exportHistory()`: The history as CSV, or null before the first epoch.
- `exportModel()`: The best checkpoint as JSON, or null without a checkpoint.
- `buildModel()`: Builds the complete tfjs model using the layers from the model design widget. It sets the correct input names for the input layers as "in_<feature>". The output layers dependency graph is build and the loss is applied to the output tensor for training.
- `getModel(name)`: Returns the model for named checkpoints for other widgets to use.
- `getAvailableModels()`: Returns the available model checkpoints
- `initModel()`: Initializes the model for training and preps the UI.
- `training()`: Runs the tf training loop and keeps the UI up-to-date
- `saveCurrentModel(name)`: Saves the current model as a checkpoint for other widgets to use later.

**Editing config:** `label: Model Training` · `exportFormats: text/csv, application/json`

## `WebwriterModelPrediction` (`<webwriter-model-prediction>`)

The try-out step of a deep learning lesson: students set their own inputs (draw an image, pick a class, move a
number slider within the dataset's range) or take a random sample and see the prediction. `featurewidgetid` names
the `<webwriter-feature-engineering>`, `modelwidgetid` the `<webwriter-model-training>`. It needs a checkpoint from
training.

The drawing area takes pen, touch and mouse. "Show Random Test Sample" fills the inputs from a random sample without a pointer.

| Name (Attribute Name) | Type | Description | Default |
| :-- | :-- | :-- | :-- |
| `selectedmodelname` | `string` | The checkpoint to use: "best" (default), saved at each new lowest validation loss, or "epoch-N", saved when a training run ended at epoch N. Students can switch it in the widget. | - |
| `modelwidgetid` | `string` | The `id` of the `<webwriter-model-training>` widget whose checkpoints are used, not the id of the `<webwriter-model-designing>` widget. | - |

**Shared attributes:** `featurewidgetid` (see Shared attributes).

**CSS parts:**
- `inputs`: The input fields of the model.
- `outputs`: The predicted outputs of the model.

**Editing config:** `label: Model Prediction`

## `WebwriterModelEvaluation` (`<webwriter-model-evaluation>`)

The evaluation step of a deep learning lesson: shows how a trained model does on the test samples (about 10 % of the
dataset) as a loss distribution or as the worst-predicted samples. `featurewidgetid` names the
`<webwriter-feature-engineering>`, `modelwidgetid` the `<webwriter-model-training>`. It needs a checkpoint from
training.

| Name (Attribute Name) | Type | Description | Default |
| :-- | :-- | :-- | :-- |
| `selectedmodelname` | `string` | The checkpoint to evaluate: "best" (default), saved at each new lowest validation loss, or "epoch-N", saved when a training run ended at epoch N. Students can switch it in the widget. | - |
| `modelwidgetid` | `string` | The `id` of the `<webwriter-model-training>` widget whose checkpoints are evaluated, not the id of the `<webwriter-model-designing>` widget. | - |

**Shared attributes:** `featurewidgetid` (see Shared attributes).

**CSS parts:**
- `test`: The result of the selected test.

**Methods:**
- `getModelSelect()`: Renders the model select field allowing the user to change the model checkpoint that is used for testing.

**Editing config:** `label: Model Evaluation`

## Shared attributes
Shared by `<webwriter-model-designing>`, `<webwriter-model-training>`, `<webwriter-model-prediction>`, `<webwriter-model-evaluation>`:

| Name (Attribute Name) | Type | Description | Default |
| :-- | :-- | :-- | :-- |
| `featurewidgetid` | `string` | The `id` of the `<webwriter-feature-engineering>` widget whose dataset this widget uses. | - |

## Examples
Markup from the package's snippets: the most complete example of each widget variant, and one from each snippet. `…` marks a data URL shortened to its media type. Copy the structure and attribute encoding, then replace the content.

<details>
<summary>MNIST-Image To-Number: <code>&lt;webwriter-feature-engineering&gt;</code></summary>

```html
<webwriter-feature-engineering id="ww-af019619-7412-4925-b401-01e39c653d76" limit="80" editmode="edit"><script type="application/json" slot="data">{"samples":[{"image_bytes":"data:image/png;base64,…","label":"7"},{"image_bytes":"data:image/png;base64,…","label":"2"},{"image_bytes":"data:image/png;base64,…","label":"1"},{"image_bytes":"data:image/png;base64,…","label":"0"},{"image_bytes":"data:image/png;base64,…","label":"4"},{"image_bytes":"data:image/png;base64,…","label":"1"},{"image_bytes":"data:image/png;base64,…","label":"4"},{"image_bytes":"data:image/png;base64,…","label":"9"},{"image_bytes":"data:image/png;base64,…","label":"5"},{"image_bytes":"data:image/png;base64,…","label":"9"},{"image_bytes":"data:image/png;base64,…","label":"0"},{"image_bytes":"data:image/png;base64,…","label":"6"},{"image_bytes":"data:image/png;base64,…","label":"9"},{"image_bytes":"data:image/png;base64,…","label":"0"},{"image_bytes":"data:image/png;base64,…","label":"1"},{"image_bytes":"data:image/png;base64,…","label":"5"},{"image_bytes":"data:image/png;base64,…","label":"9"},{"image_bytes":"data:image/png;base64,…","label":"7"},{"image_bytes":"data:image/png;base64,…","label":"3"},{"image_bytes":"data:image/png;base64,…","label":"4"},{"image_bytes":"data:image/png;base64,…","label":"9"},{"image_bytes":"data:image/png;base64,…","label":"6"},{"image_bytes":"data:image/png;base64,…","label":"6"},{"image_bytes":"data:image/png;base64,…","label":"5"},{"image_bytes":"data:image/png;base64,…","label":"4"},{"image_bytes":"data:image/png;base64,…","label":"0"},{"image_bytes":"data:image/png;base64,…","label":"7"},{"image_bytes":"data:image/png;base64,…","label":"4"},{"image_bytes":"data:image/png;base64,…","label":"0"},{"image_bytes":"data:image/png;base64,…","label":"1"},{"image_bytes":"data:image/png;base64,…","label":"3"},{"image_bytes":"data:image/png;base64,…","label":"1"},{"image_bytes":"data:image/png;base64,…","label":"3"},{"image_bytes":"data:image/png;base64,…","label":"4"},{"image_bytes":"data:image/png;base64,…","label":"7"},{"image_bytes":"data:image/png;base64,…","label":"2"},{"image_bytes":"data:image/png;base64,…","label":"7"},{"image_bytes":"data:image/png;base64,…","label":"1"},{"image_bytes":"data:image/png;base64,…","label":"2"},{"image_bytes":"data:image/png;base64,…","label":"1"},{"image_bytes":"data:image/png;base64,…","label":"1"},{"image_bytes":"data:image/png;base64,…","label":"7"},{"image_bytes":"data:image/png;base64,…","label":"4"},{"image_bytes":"data:image/png;base64,…","label":"2"},{"image_bytes":"data:image/png;base64,…","label":"3"},{"image_bytes":"data:image/png;base64,…","label":"5"},{"image_bytes":"data:image/png;base64,…","label":"2"},{"image_bytes":"data:image/png;base64,…","label":"4"},{"image_bytes":"data:image/png;base64,…","label":"6"},{"image_bytes":"data:image/png;base64,…","label":"3"},{"image_bytes":"data:image/png;base64,…","label":"5"},{"image_bytes":"data:image/png;base64,…","label":"5"},{"image_bytes":"data:image/png;base64,…","label":"6"},{"image_bytes":"data:image/png;base64,…","label":"0"},{"image_bytes":"data:image/png;base64,…","label":"9"},{"image_bytes":"data:image/png;base64,…","label":"5"},{"image_bytes":"data:image/png;base64,…","label":"7"},{"image_bytes":"data:image/png;base64,…","label":"8"},{"image_bytes":"data:image/png;base64,…","label":"9"},{"image_bytes":"data:image/png;base64,…","label":"3"},{"image_bytes":"data:image/png;base64,…","label":"7"},{"image_bytes":"data:image/png;base64,…","label":"6"},{"image_bytes":"data:image/png;base64,…","label":"3"},{"image_bytes":"data:image/png;base64,…","label":"0"},{"image_bytes":"data:image/png;base64,…","label":"0"},{"image_bytes":"data:image/png;base64,…","label":"2"},{"image_bytes":"data:image/png;base64,…","label":"9"},{"image_bytes":"data:image/png;base64,…","label":"3"},{"image_bytes":"data:image/png;base64,…","label":"2"},{"image_bytes":"data:image/png;base64,…","label":"6"},{"image_bytes":"data:image/png;base64,…","label":"2"},{"image_bytes":"data:image/png;base64,…","label":"8"},{"image_bytes":"data:image/png;base64,…","label":"6"},{"image_bytes":"data:image/png;base64,…","label":"5"},{"image_bytes":"data:image/png;base64,…","label":"8"},{"image_bytes":"data:image/png;base64,…","label":"8"},{"image_bytes":"data:image/png;base64,…","label":"8"},{"image_bytes":"data:image/png;base64,…","label":"8"},{"image_bytes":"data:image/png;base64,…","label":"8"},{"image_bytes":"data:image/png;base64,…","label":"8"}],"fieldProps":{"image_bytes":{"type":"Image Encoding","settings":{"shema":"binary","width":28,"height":28,"transform":"grayscale"}},"label":{"type":"Class Encoding","settings":{"type":"one-hot"}}}}</script></webwriter-feature-engineering>
```

</details>

<details>
<summary>MNIST-Image To-Number: <code>&lt;webwriter-model-designing&gt;</code></summary>

```html
<webwriter-model-designing id="ww-13d7e5a6-741f-4895-b05c-5d0be2e395e9" featurewidgetid="ww-af019619-7412-4925-b401-01e39c653d76" editmode="edit" maxmodelparameters="100000" maxlayerparameters="10000"><script type="application/json" slot="data">{"design":[{"id":1,"posX":11,"posY":84,"inputConnections":{},"type":"input","valid":true,"select":"image_bytes"},{"id":2,"posX":241,"posY":84,"inputConnections":{"input_1":{"node":"1","input":"output_1"}},"type":"conv","valid":true,"kernel":"9","stride":"3","numkernels":"4"},{"id":3,"posX":436,"posY":84,"inputConnections":{"input_1":{"node":"2","input":"output_1"}},"type":"activation","valid":true,"dim":[10,10,4],"act":"tanh"},{"id":4,"posX":849,"posY":83,"inputConnections":{"input_1":{"node":"5","input":"output_1"}},"type":"fcl","valid":true,"dim":10},{"id":5,"posX":668,"posY":83,"inputConnections":{"input_1":{"node":"3","input":"output_1"}},"type":"flatten","valid":true,"dim":[400]},{"id":6,"posX":1037,"posY":81,"inputConnections":{"input_1":{"node":"4","input":"output_1"}},"type":"activation","valid":true,"dim":[10],"act":"Softmax"},{"id":7,"posX":1281,"posY":83,"inputConnections":{"input_1":{"node":"6","input":"output_1"}},"type":"output","valid":true,"select":"label","loss":"BCE"}]}</script></webwriter-model-designing>
```

</details>

<details>
<summary>MNIST-Image To-Number: <code>&lt;webwriter-model-training&gt;</code></summary>

```html
<webwriter-model-training id="ww-3eaac6cf-0c62-4cee-afa6-78725cf76be2" featurewidgetid="ww-af019619-7412-4925-b401-01e39c653d76" modelwidgetid="ww-13d7e5a6-741f-4895-b05c-5d0be2e395e9" editmode="edit"><script type="application/json" slot="data">{"modelVersions":{"best":"data:application/json;base64,…"}}</script></webwriter-model-training>
```

</details>

<details>
<summary>MNIST-Image To-Number: <code>&lt;webwriter-model-prediction&gt;</code></summary>

```html
<webwriter-model-prediction id="ww-9e11563f-c360-497d-8ca8-bb3409a9e9d4" selectedmodelname="best" featurewidgetid="ww-af019619-7412-4925-b401-01e39c653d76" modelwidgetid="ww-3eaac6cf-0c62-4cee-afa6-78725cf76be2"></webwriter-model-prediction>
```

</details>

<details>
<summary>MNIST-Image To-Number: <code>&lt;webwriter-model-evaluation&gt;</code></summary>

```html
<webwriter-model-evaluation id="ww-9d5df6b7-ffe4-498e-86ff-0e633f477961" selectedmodelname="best" featurewidgetid="ww-af019619-7412-4925-b401-01e39c653d76" modelwidgetid="ww-3eaac6cf-0c62-4cee-afa6-78725cf76be2"></webwriter-model-evaluation>
```

</details>

## Snippets
Examples and templates that WebWriter inserts as they are: MNIST-Image To-Number (`@webwriter/deep-learning-model/snippets/MNIST-Image-to-Number.html`).

*Attributes configure a widget in HTML; properties, methods and events are its JavaScript API. Signals are values a widget publishes; a widget with an id publishes them as `#id[signal]`, which another widget's effect attribute reads. Editing config describes how [WebWriter](https://webwriter.app) treats the widget.*
<!-- webwriter:reference:end -->

---
*Generated with @webwriter/build@1.16.0*
