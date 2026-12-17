const multer = require("multer");
const { ALLOWED_MIME_TYPES, MAX_FILE_SIZE } = require("../services/storageService");

// Configure multer with memory storage so buffer can be inspected & processed by storageService
const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
    if (!ALLOWED_MIME_TYPES[file.mimetype?.toLowerCase()]) {
        const err = new Error("Invalid file type. Only JPEG, PNG, and WebP images are supported.");
        err.statusCode = 400;
        return cb(err, false);
    }
    cb(null, true);
};

const upload = multer({
    storage,
    limits: {
        fileSize: MAX_FILE_SIZE,
        files: 1 // Single meal photo per request
    },
    fileFilter
});

const uploadSingleMealPhoto = (req, res, next) => {
    const uploader = upload.single("photo");

    uploader(req, res, (err) => {
        if (err instanceof multer.MulterError) {
            if (err.code === "LIMIT_FILE_SIZE") {
                return res.status(400).json({
                    message: "Image file is too large. Maximum size limit is 5 MB."
                });
            }
            return res.status(400).json({
                message: `Upload error: ${err.message}`
            });
        } else if (err) {
            return res.status(err.statusCode || 400).json({
                message: err.message || "Failed to process uploaded file."
            });
        }

        if (req.file && (req.file.size === 0 || !req.file.buffer || req.file.buffer.length === 0)) {
            return res.status(400).json({
                message: "Empty file provided. Please upload a valid image file."
            });
        }

        next();
    });
};

module.exports = {
    uploadSingleMealPhoto
};
