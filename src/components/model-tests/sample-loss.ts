import type * as TF from "@tensorflow/tfjs";
import getTF from "../../model/tflib";

const tf = await getTF();

/** Return the sum of absolute differences over all outputs. The caller owns the predictions. */
export function evaluateSample(model: TF.LayersModel, sample: Record<string, TF.Tensor>) {
    return tf.tidy(() => {
        const inputs = model.inputNames.map(name => {
            const value = sample[name.replace(/^in_/, "")];
            return value.reshape([1, ...value.shape]);
        });
        const result = model.predict(inputs, { batchSize: 1 });
        const outputs = Array.isArray(result) ? result : [result];
        let loss = 0;
        const predictions = model.outputNames.map((name, i) => {
            const expected = sample[name.replace(/^out_/, "")];
            // Drop only the batch dimension. Images and one-value fields can have singleton axes.
            const prediction = outputs[i].reshape(expected.shape);
            loss += expected.sub(prediction).abs().sum().dataSync()[0];
            return prediction;
        });
        return { loss, predictions };
    });
}
