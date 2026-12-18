import type { Constructor, FeatureSettings, FeatureTransformation } from './feature';

import type * as TF from "@tensorflow/tfjs";
import getTF from "../tflib";
const tf = await getTF();

type RawSample = Record<string, string>
type TensorSample = Record<string, TF.Tensor>

/**
* This class is a wrapper that references the original data and allows to access samples, batches and training/validation/testing splits
*/
export class Dataset {

    /**
    * The original dataset
    */
    protected dataset: Array<RawSample>;
    /**
    * The end of the training section (index excluded)
    */
    public readonly trainingEnd: number;
    /**
    * The end of the validation section (index excluded)
    */
    public readonly validationEnd: number;
    /**
     * The fields/column names of the dataset table
     * (Note: This is captured only by the first entry of the datasets keys)
     */
    public readonly fields: Array<string>;

    /**
    * This class is a wrapper that references the original data and allows to access samples, batches and training/validation/testing splits
    */
    constructor(dataset: Array<RawSample>, trainingPercentile = 0.7, validationPercentile = 0.2, limit = 10000) {
        this.dataset = dataset.slice(0, limit);
        this.fields = Object.keys(dataset[0]);
        tf.util.shuffle(this.dataset);
        this.trainingEnd = Math.floor(this.dataset.length * trainingPercentile);
        this.validationEnd = Math.floor(this.dataset.length * (trainingPercentile + validationPercentile));
    }

    /**
     * Returns a sample from the dataset
     * (note: the dataset is shuffled)
     * @param id The id of the sample
     */
    getSample(id: number): RawSample {
        return this.dataset[id];
    }

    /**
     * Returns all samples from the training portion of the dataset
     */
    getSamples(): Array<RawSample> {
        return this.dataset;
    }

    /**
     * Returns all samples from the training portion of the dataset
     */
    getTrainingSamples(): Array<RawSample> {
        return this.dataset.slice(0, this.trainingEnd);
    }

    /**
     * Returns all samples from the training portion of the dataset
     */
    getValidationSamples(): Array<RawSample> {
        return this.dataset.slice(this.trainingEnd, this.validationEnd);
    }

    /**
     * Returns all samples from the training portion of the dataset
     */
    getTestSamples(): Array<RawSample> {
        return this.dataset.slice(this.validationEnd);
    }

    length() {
        return this.dataset.length;
    }
}

/**
* This class is a wrapper that references the original dataset and any accessed Sample will be transformed and delivered as tensors
*/
export class TransformedDataset {
    public readonly dataset: Dataset;
    public featureMaps: Record<string, FeatureTransformation> = Object.create(null);
    private cache: Array<TensorSample> = [];

    /**
    * This class is a wrapper that references the original dataset and any accessed Sample will be transformed and delivered as tensors
    */
    constructor(dataset: Dataset, featureMaps: Record<string, Constructor<FeatureTransformation>>, settings: Record<string, FeatureSettings>) {
        this.dataset = dataset;
        for (let field in featureMaps) {
            let FeatureTransformationConstructor = featureMaps[field];
            try {
                this.featureMaps[field] = new FeatureTransformationConstructor(dataset.getSamples().map(v => v[field]), settings[field])
            } catch (e) {
                // The transformation is not applicable to this column; it stays out of the feature maps.
            }
        }
    }

    /** Each caller owns its tensors. Cache only the fields requested so far. */
    async transformSample(sample: RawSample, fields?: Set<string>, cacheId?: number): Promise<TensorSample> {
        const cache = this.cache;
        const keys = Object.keys(sample).filter(key => (!fields || fields.has(key)) && this.featureMaps[key]);
        const values = await Promise.allSettled(keys.map(async key => {
            const saved = cacheId === undefined ? undefined : cache[cacheId]?.[key];
            return saved ? saved.clone() : this.featureMaps[key].transform(sample[key]);
        }));
        const tensors: TensorSample = Object.create(null);
        // Wait for the other transformations even after an error so their tensors can be disposed.
        const failed = values.find(value => value.status === "rejected");
        if (failed) {
            for (const value of values) if (value.status === "fulfilled") value.value.dispose();
            throw failed.reason;
        }
        values.forEach((value, index) => {
            if (value.status !== "fulfilled") return;
            const key = keys[index];
            tensors[key] = value.value;
            // Do not repopulate a cache cleared during an asynchronous image transform.
            if (cacheId !== undefined && this.cache === cache) {
                const row = cache[cacheId] ??= Object.create(null);
                row[key] ??= value.value.clone();
            }
        });
        return tensors;
    }

    /** The sample at a shuffled index, including any fields omitted by earlier batches. */
    getSample(id: number, enableCache = false): Promise<TensorSample> {
        return this.transformSample(this.dataset.getSample(id), undefined, enableCache ? id : undefined);
    }

    /** Transform each selected field once, even when it is also a training target. */
    async getSampleAsInputsOutputs(id: number, inFields: Set<string>, outFields: Set<string>, enableCache = false) {
        const selected = new Set([...inFields, ...outFields]);
        const sample = await this.transformSample(this.dataset.getSample(id), selected, enableCache ? id : undefined);
        const inputs: TensorSample = {};
        const outputs: TensorSample = {};
        for (const [field, tensor] of Object.entries(sample)) {
            if (inFields.has(field)) inputs["in_" + field] = tensor;
            if (outFields.has(field)) outputs["out_" + field] = inFields.has(field) ? tensor.clone() : tensor;
        }
        return {inputs, outputs};
    }

    /**
     * Returns a generator for the training portion of the dataset
     */
    getTrainingDataGenerator(inFields: Set<string>, outFields: Set<string>, enableCache=false): () => AsyncGenerator<{ xs: TensorSample; ys: TensorSample }> {
        let that = this;
        async function* dataGenerator() {
            const numElements = that.dataset.trainingEnd;
            let index = 0;

            while (index < numElements) {
                const sample = await that.getSampleAsInputsOutputs(index, inFields, outFields, enableCache);
                yield {xs:sample.inputs, ys: sample.outputs};
                index++;
            }
        }
        return dataGenerator;
    }

    /**
     * Returns a generator for the training portion of the dataset
     */
    getValidationDataGenerator(inFields: Set<string>, outFields: Set<string>, enableCache=false): () => AsyncGenerator<{ xs: TensorSample; ys: TensorSample }> {
        let that = this;
        async function* dataGenerator() {
            const numElements = that.dataset.validationEnd;
            let index = that.dataset.trainingEnd;
            while (index < numElements) {
                const sample = await that.getSampleAsInputsOutputs(index, inFields, outFields, enableCache);
                yield {xs:sample.inputs, ys: sample.outputs};
                index++;
            }
        }
        return dataGenerator;
    }

    /**
     * Returns a generator for the training portion of the dataset
     */
    getTestDataGenerator(inFields: Set<string>, outFields: Set<string>, enableCache=false): () => AsyncGenerator<{ xs: TensorSample; ys: TensorSample }> {
        let that = this;
        async function* dataGenerator() {
            const numElements = that.dataset.length();
            let index = that.dataset.validationEnd;
            while (index < numElements) {
                const sample = await that.getSampleAsInputsOutputs(index, inFields, outFields, enableCache);
                yield {xs:sample.inputs, ys: sample.outputs};
                index++;
            }
        }
        return dataGenerator;
    }
    
    clearCache() {
        this.cache.forEach(function(sample) {
            Object.values(sample).forEach(t => t.dispose())
        })
        this.cache = [];
    }

    length() {
        return this.dataset.length();
    }
}