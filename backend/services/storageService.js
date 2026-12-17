const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

// Local development storage directory
const UPLOADS_DIR = path.resolve(__dirname, "..", "uploads", "meals");

// Ensure upload directory exists
if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// Supported MIME types and safe extension mappings
const ALLOWED_MIME_TYPES = {
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp"
};

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

/**
 * Validates and saves a meal image buffer to secure storage.
 * @param {Buffer} fileBuffer
 * @param {string} originalFileName
 * @param {string} mimeType
 * @returns {Promise<{ storageKey: string, originalFileName: string, mimeType: string, sizeBytes: number }>}
 */
const saveMealImage = async (fileBuffer, originalFileName, mimeType) => {
    if (!fileBuffer || !Buffer.isBuffer(fileBuffer) || fileBuffer.length === 0) {
        const error = new Error("Invalid or empty file buffer provided.");
        error.statusCode = 400;
        throw error;
    }

    if (fileBuffer.length > MAX_FILE_SIZE) {
        const error = new Error("File exceeds maximum allowed size of 5 MB.");
        error.statusCode = 400;
        throw error;
    }

    const safeExtension = ALLOWED_MIME_TYPES[mimeType?.toLowerCase()];
    if (!safeExtension) {
        const error = new Error("Unsupported image format. Allowed formats: JPEG, PNG, WebP.");
        error.statusCode = 400;
        throw error;
    }

    // Generate random collision-free storage key (e.g. meal_a1b2c3d4e5f6...jpg)
    const randomHex = crypto.randomBytes(16).toString("hex");
    const storageKey = `meal_${Date.now()}_${randomHex}${safeExtension}`;
    const targetFilePath = path.join(UPLOADS_DIR, storageKey);

    // Write file to disk
    await fs.promises.writeFile(targetFilePath, fileBuffer);

    return {
        storageKey,
        originalFileName: path.basename(originalFileName || `meal${safeExtension}`),
        mimeType,
        sizeBytes: fileBuffer.length
    };
};

/**
 * Resolves safe absolute path for a storage key, preventing path traversal attacks.
 * @param {string} storageKey
 * @returns {string|null}
 */
const getMealImagePath = (storageKey) => {
    if (!storageKey || typeof storageKey !== "string") return null;

    // Sanitize to prevent path traversal (e.g., ../../etc/passwd)
    const sanitizedKey = path.basename(storageKey);
    const resolvedPath = path.join(UPLOADS_DIR, sanitizedKey);

    if (fs.existsSync(resolvedPath)) {
        return resolvedPath;
    }
    return null;
};

/**
 * Returns a readable stream for the image or null if not found.
 * @param {string} storageKey
 * @returns {fs.ReadStream|null}
 */
const getMealImageStream = (storageKey) => {
    const filePath = getMealImagePath(storageKey);
    if (!filePath) return null;
    return fs.createReadStream(filePath);
};

/**
 * Deletes a meal image from storage.
 * @param {string} storageKey
 * @returns {Promise<boolean>}
 */
const deleteMealImage = async (storageKey) => {
    const filePath = getMealImagePath(storageKey);
    if (!filePath) return false;

    try {
        await fs.promises.unlink(filePath);
        return true;
    } catch (err) {
        console.error(`Failed to delete meal image ${storageKey}:`, err);
        return false;
    }
};

module.exports = {
    saveMealImage,
    getMealImagePath,
    getMealImageStream,
    deleteMealImage,
    ALLOWED_MIME_TYPES,
    MAX_FILE_SIZE
};
