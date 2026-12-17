const jpeg = require("jpeg-js");
const { PNG } = require("pngjs");

const DEFAULT_MAX_DIMENSION = 1024;
const DEFAULT_JPEG_QUALITY = 80;
const ALREADY_OPTIMIZED_SIZE_THRESHOLD = 350 * 1024; // 350 KB

/**
 * Resizes an RGBA buffer using bilinear interpolation with boundary clamping.
 * 
 * @param {Buffer|Uint8Array} srcData - Raw RGBA pixel array
 * @param {number} srcWidth - Source width in pixels
 * @param {number} srcHeight - Source height in pixels
 * @param {number} dstWidth - Destination width in pixels
 * @param {number} dstHeight - Destination height in pixels
 * @returns {Buffer} Resized RGBA pixel buffer
 */
function resizeRgba(srcData, srcWidth, srcHeight, dstWidth, dstHeight) {
    if (srcWidth === dstWidth && srcHeight === dstHeight) {
        return Buffer.from(srcData);
    }
    const dstData = Buffer.alloc(dstWidth * dstHeight * 4);
    const xRatio = srcWidth / dstWidth;
    const yRatio = srcHeight / dstHeight;

    for (let y = 0; y < dstHeight; y++) {
        const srcY = Math.max(0, Math.min(srcHeight - 1, (y + 0.5) * yRatio - 0.5));
        const y0 = Math.floor(srcY);
        const y1 = Math.min(srcHeight - 1, y0 + 1);
        const yWeight = srcY - y0;

        const dstRowOffset = y * dstWidth * 4;
        const srcRowOffset0 = y0 * srcWidth * 4;
        const srcRowOffset1 = y1 * srcWidth * 4;

        for (let x = 0; x < dstWidth; x++) {
            const srcX = Math.max(0, Math.min(srcWidth - 1, (x + 0.5) * xRatio - 0.5));
            const x0 = Math.floor(srcX);
            const x1 = Math.min(srcWidth - 1, x0 + 1);
            const xWeight = srcX - x0;

            const idx00 = srcRowOffset0 + x0 * 4;
            const idx10 = srcRowOffset0 + x1 * 4;
            const idx01 = srcRowOffset1 + x0 * 4;
            const idx11 = srcRowOffset1 + x1 * 4;

            const dstOffset = dstRowOffset + x * 4;

            const w00 = (1 - xWeight) * (1 - yWeight);
            const w10 = xWeight * (1 - yWeight);
            const w01 = (1 - xWeight) * yWeight;
            const w11 = xWeight * yWeight;

            dstData[dstOffset] = Math.round(srcData[idx00] * w00 + srcData[idx10] * w10 + srcData[idx01] * w01 + srcData[idx11] * w11);
            dstData[dstOffset + 1] = Math.round(srcData[idx00 + 1] * w00 + srcData[idx10 + 1] * w10 + srcData[idx01 + 1] * w01 + srcData[idx11 + 1] * w11);
            dstData[dstOffset + 2] = Math.round(srcData[idx00 + 2] * w00 + srcData[idx10 + 2] * w10 + srcData[idx01 + 2] * w01 + srcData[idx11 + 2] * w11);
            dstData[dstOffset + 3] = Math.round(srcData[idx00 + 3] * w00 + srcData[idx10 + 3] * w10 + srcData[idx01 + 3] * w01 + srcData[idx11 + 3] * w11);
        }
    }
    return dstData;
}

/**
 * Composites translucent/transparent pixels (alpha < 255) onto a solid background (default white).
 * 
 * @param {Buffer|Uint8Array} rgbaBuffer - RGBA pixel buffer
 * @param {number} [bgR=255] - Background red component [0-255]
 * @param {number} [bgG=255] - Background green component [0-255]
 * @param {number} [bgB=255] - Background blue component [0-255]
 * @returns {Buffer|Uint8Array} Composited RGBA buffer with full opacity (alpha = 255)
 */
function compositeAlpha(rgbaBuffer, bgR = 255, bgG = 255, bgB = 255) {
    let hasTransparency = false;
    for (let i = 3; i < rgbaBuffer.length; i += 4) {
        if (rgbaBuffer[i] < 255) {
            hasTransparency = true;
            break;
        }
    }
    if (!hasTransparency) return rgbaBuffer;

    for (let i = 0; i < rgbaBuffer.length; i += 4) {
        const a = rgbaBuffer[i + 3] / 255;
        if (a < 1) {
            rgbaBuffer[i] = Math.round(rgbaBuffer[i] * a + bgR * (1 - a));
            rgbaBuffer[i + 1] = Math.round(rgbaBuffer[i + 1] * a + bgG * (1 - a));
            rgbaBuffer[i + 2] = Math.round(rgbaBuffer[i + 2] * a + bgB * (1 - a));
            rgbaBuffer[i + 3] = 255;
        }
    }
    return rgbaBuffer;
}

/**
 * Calculates new dimensions keeping aspect ratio within maxDimension.
 * 
 * @param {number} srcWidth
 * @param {number} srcHeight
 * @param {number} maxDimension
 * @returns {{ dstWidth: number, dstHeight: number }}
 */
function calculateTargetDimensions(srcWidth, srcHeight, maxDimension) {
    let dstWidth = srcWidth;
    let dstHeight = srcHeight;
    if (srcWidth > maxDimension || srcHeight > maxDimension) {
        if (srcWidth >= srcHeight) {
            dstHeight = Math.max(1, Math.round((srcHeight * maxDimension) / srcWidth));
            dstWidth = maxDimension;
        } else {
            dstWidth = Math.max(1, Math.round((srcWidth * maxDimension) / srcHeight));
            dstHeight = maxDimension;
        }
    }
    return { dstWidth, dstHeight };
}

/**
 * Decodes image buffer into raw RGBA pixels and dimensions.
 * Handles PNG, JPEG, and auto-detects true format if MIME type is incorrect.
 * 
 * @param {Buffer} buffer
 * @param {string} [mimeType]
 * @returns {{ width: number, height: number, data: Buffer|Uint8Array, format: string }}
 */
function decodeImage(buffer, mimeType) {
    const mime = (mimeType || "").toLowerCase();

    // Check PNG signature first if MIME type hints PNG or buffer starts with 89 50 4E 47
    const isPngSignature = buffer.length > 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
    const isJpegSignature = buffer.length > 2 && buffer[0] === 0xff && buffer[1] === 0xd8;

    if (mime.includes("png") || isPngSignature) {
        try {
            const png = PNG.sync.read(buffer);
            return {
                width: png.width,
                height: png.height,
                data: png.data,
                format: "png"
            };
        } catch (pngErr) {
            try {
                const decoded = jpeg.decode(buffer, { useTArray: true });
                return {
                    width: decoded.width,
                    height: decoded.height,
                    data: decoded.data,
                    format: "jpeg"
                };
            } catch {
                throw new Error(`Failed to decode PNG image: ${pngErr.message}`);
            }
        }
    }

    // Default to JPEG decoding
    try {
        const decoded = jpeg.decode(buffer, { useTArray: true });
        return {
            width: decoded.width,
            height: decoded.height,
            data: decoded.data,
            format: "jpeg"
        };
    } catch (jpegErr) {
        // Fallback to PNG in case of mislabeled format
        try {
            const png = PNG.sync.read(buffer);
            return {
                width: png.width,
                height: png.height,
                data: png.data,
                format: "png"
            };
        } catch {
            throw new Error(`Unsupported or corrupted image file: ${jpegErr.message}`);
        }
    }
}

/**
 * Optimizes an uploaded image for Gemini Vision analysis.
 * Resizes large images while maintaining aspect ratio (default max 1024px),
 * converts to JPEG (default quality 80), safely composites alpha transparency onto white,
 * and skips re-encoding if the image is already optimal.
 * 
 * @param {Buffer} imageBuffer - Raw image buffer
 * @param {string} [mimeType] - MIME type of the uploaded image
 * @param {Object} [options]
 * @param {number} [options.maxDimension] - Max width/height (default 1024 or env IMAGE_PREPROCESS_MAX_DIMENSION)
 * @param {number} [options.jpegQuality] - JPEG quality [1-100] (default 80 or env IMAGE_PREPROCESS_JPEG_QUALITY)
 * @returns {Promise<{
 *   buffer: Buffer,
 *   mimeType: string,
 *   optimized: boolean,
 *   reason?: string,
 *   originalSize: number,
 *   optimizedSize: number,
 *   width?: number,
 *   height?: number,
 *   originalWidth?: number,
 *   originalHeight?: number,
 *   compressionRatio?: number,
 *   durationMs: number
 * }>}
 */
async function optimizeImageForVision(imageBuffer, mimeType, options = {}) {
    const startTime = Date.now();
    const maxDimension = options.maxDimension || parseInt(process.env.IMAGE_PREPROCESS_MAX_DIMENSION, 10) || DEFAULT_MAX_DIMENSION;
    const quality = options.jpegQuality || parseInt(process.env.IMAGE_PREPROCESS_JPEG_QUALITY, 10) || DEFAULT_JPEG_QUALITY;

    if (!imageBuffer || !Buffer.isBuffer(imageBuffer) || imageBuffer.length === 0) {
        return {
            buffer: imageBuffer,
            mimeType: mimeType || "image/jpeg",
            optimized: false,
            reason: "empty_or_invalid_buffer",
            originalSize: imageBuffer ? imageBuffer.length : 0,
            optimizedSize: imageBuffer ? imageBuffer.length : 0,
            durationMs: 0
        };
    }

    const originalSize = imageBuffer.length;
    let decoded;
    try {
        decoded = decodeImage(imageBuffer, mimeType);
    } catch (err) {
        console.warn(`[IMAGE PREPROCESSOR] Image decode failed (${err.message}). Bypassing optimization and using original buffer.`);
        return {
            buffer: imageBuffer,
            mimeType: mimeType || "image/jpeg",
            optimized: false,
            reason: `decode_failed: ${err.message}`,
            originalSize,
            optimizedSize: originalSize,
            durationMs: Date.now() - startTime
        };
    }

    const { width: srcWidth, height: srcHeight, data: srcData, format } = decoded;

    // Check if image is already optimal:
    // Format is already JPEG, dimensions <= maxDimension, and file size <= ALREADY_OPTIMIZED_SIZE_THRESHOLD
    const isJpeg = format === "jpeg" || (mimeType && mimeType.toLowerCase().includes("jpeg"));
    if (isJpeg && srcWidth <= maxDimension && srcHeight <= maxDimension && originalSize <= ALREADY_OPTIMIZED_SIZE_THRESHOLD) {
        return {
            buffer: imageBuffer,
            mimeType: "image/jpeg",
            optimized: false,
            reason: "already_optimized",
            originalSize,
            optimizedSize: originalSize,
            width: srcWidth,
            height: srcHeight,
            originalWidth: srcWidth,
            originalHeight: srcHeight,
            compressionRatio: 1.0,
            durationMs: Date.now() - startTime
        };
    }

    const { dstWidth, dstHeight } = calculateTargetDimensions(srcWidth, srcHeight, maxDimension);

    // Resize RGBA data
    let processedData = resizeRgba(srcData, srcWidth, srcHeight, dstWidth, dstHeight);

    // Composite any transparent pixels onto solid white background
    processedData = compositeAlpha(processedData, 255, 255, 255);

    // Encode to efficient JPEG
    const encoded = jpeg.encode({ data: processedData, width: dstWidth, height: dstHeight }, quality);
    const optimizedBuffer = Buffer.from(encoded.data);
    const durationMs = Date.now() - startTime;
    const compressionRatio = +(optimizedBuffer.length / originalSize).toFixed(3);

    console.log(`[IMAGE PREPROCESSOR] Optimized ${format.toUpperCase()} (${srcWidth}x${srcHeight}, ${(originalSize / 1024).toFixed(1)} KB) -> JPEG (${dstWidth}x${dstHeight}, ${(optimizedBuffer.length / 1024).toFixed(1)} KB, ratio: ${(compressionRatio * 100).toFixed(1)}%) in ${durationMs}ms`);

    return {
        buffer: optimizedBuffer,
        mimeType: "image/jpeg",
        optimized: true,
        originalSize,
        optimizedSize: optimizedBuffer.length,
        width: dstWidth,
        height: dstHeight,
        originalWidth: srcWidth,
        originalHeight: srcHeight,
        compressionRatio,
        durationMs
    };
}

module.exports = {
    optimizeImageForVision,
    resizeRgba,
    compositeAlpha,
    calculateTargetDimensions,
    decodeImage,
    DEFAULT_MAX_DIMENSION,
    DEFAULT_JPEG_QUALITY
};
