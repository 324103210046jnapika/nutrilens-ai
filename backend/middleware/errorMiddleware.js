const notFoundHandler = (req, res, next) => {
    res.status(404).json({
        message: `Endpoint not found: ${req.method} ${req.originalUrl}`
    });
};

const errorHandler = (err, req, res, next) => {
    // Server-side logging only (never send raw stacks to client)
    console.error(`[Error] ${req.method} ${req.originalUrl}:`, err);

    const statusCode = res.statusCode && res.statusCode !== 200 ? res.statusCode : (err.statusCode || 500);

    const isProduction = process.env.NODE_ENV === "production";
    const clientMessage = (isProduction && statusCode === 500)
        ? "An internal server error occurred. Please try again later."
        : (err.message || "An unexpected server error occurred.");

    res.status(statusCode).json({
        message: clientMessage
    });
};

module.exports = {
    notFoundHandler,
    errorHandler
};
