import type { Tensor } from "@tensorflow/tfjs";

/** Image features use [height, width, channels], with an optional leading batch of one. */
export function imagePixels(tensor: Tensor, ink = false): ImageData {
    const shape = tensor.shape.length === 4 && tensor.shape[0] === 1 ? tensor.shape.slice(1) : tensor.shape;
    const [height, width, channels] = shape;
    if (shape.length !== 3 || ![1, 3, 4].includes(channels)) throw new RangeError("Expected grayscale, RGB or RGBA image");
    const values = tensor.dataSync();
    const pixels = new ImageData(width, height);
    for (let i = 0; i < width * height; i++) {
        const offset = i * channels;
        if (channels === 1) {
            const gray = ink ? 1 - values[offset] : values[offset];
            pixels.data.fill(gray * 255, i * 4, i * 4 + 3);
        } else {
            for (let c = 0; c < 3; c++) pixels.data[i * 4 + c] = values[offset + c] * 255;
        }
        pixels.data[i * 4 + 3] = channels === 4 ? values[offset + 3] * 255 : 255;
    }
    return pixels;
}
