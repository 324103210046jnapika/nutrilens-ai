import axios from "axios";

/**
 * Derives the active API Base URL.
 * Priority:
 * 1. Explicit environment variable: process.env.REACT_APP_API_URL
 * 2. Production browser context (non-localhost): same-origin relative path `${window.location.origin}/api`
 * 3. Local development fallback: "http://localhost:5000/api"
 */
export const getApiBaseUrl = () => {
    if (process.env.REACT_APP_API_URL) {
        return process.env.REACT_APP_API_URL.replace(/\/+$/, "");
    }
    if (
        typeof window !== "undefined" &&
        window.location &&
        window.location.hostname !== "localhost" &&
        window.location.hostname !== "127.0.0.1"
    ) {
        return `${window.location.origin}/api`;
    }
    return "http://localhost:5000/api";
};

const axiosClient = axios.create({
    baseURL: getApiBaseUrl(),
    headers: {
        "Content-Type": "application/json"
    }
});

// Request Interceptor: Attach JWT Bearer Token if available
axiosClient.interceptors.request.use(
    (config) => {
        const token = localStorage.getItem("token");
        if (token) {
            config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
    },
    (error) => {
        return Promise.reject(error);
    }
);

// Response Interceptor: Handle global 401 Unauthorized responses
axiosClient.interceptors.response.use(
    (response) => {
        return response;
    },
    (error) => {
        if (error.response && error.response.status === 401) {
            // If token expired or invalid, clear local auth session
            localStorage.removeItem("token");
            localStorage.removeItem("user");
        }
        return Promise.reject(error);
    }
);

export default axiosClient;
