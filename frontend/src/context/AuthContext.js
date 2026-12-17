import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import axiosClient from "../api/axiosClient";
import { stopAlarmScheduler, clearUserAlarmHistory } from "../utils/mealAlarmScheduler";

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [token, setToken] = useState(null);
    const [loading, setLoading] = useState(true);

    // Initialize auth state from local storage on mount
    useEffect(() => {
        const storedToken = localStorage.getItem("token");
        const storedUser = localStorage.getItem("user");

        if (storedToken && storedUser) {
            try {
                setToken(storedToken);
                setUser(JSON.parse(storedUser));
            } catch (e) {
                console.error("Failed to parse stored user data:", e);
                localStorage.removeItem("token");
                localStorage.removeItem("user");
            }
        }

        setLoading(false);
    }, []);

    // Login action
    const login = useCallback(async (email, password) => {
        const response = await axiosClient.post("/auth/login", {
            email,
            password
        });

        const { token: receivedToken, user: receivedUser } = response.data;

        localStorage.setItem("token", receivedToken);
        localStorage.setItem("user", JSON.stringify(receivedUser));

        setToken(receivedToken);
        setUser(receivedUser);

        return response.data;
    }, []);

    // Register action
    const register = useCallback(async (userData) => {
        const response = await axiosClient.post("/auth/register", userData);
        return response.data;
    }, []);

    // Logout action
    const logout = useCallback(() => {
        try {
            const raw = localStorage.getItem("user");
            const parsed = raw ? JSON.parse(raw) : null;
            const uId = user?._id || user?.id || parsed?._id || parsed?.id;
            stopAlarmScheduler();
            clearUserAlarmHistory(uId);
        } catch (e) {
            stopAlarmScheduler();
        }
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        setToken(null);
        setUser(null);
    }, [user]);

    // Refresh profile from server
    const refreshProfile = useCallback(async () => {
        try {
            const response = await axiosClient.get("/user/profile");
            if (response.data?.user) {
                setUser(response.data.user);
                localStorage.setItem("user", JSON.stringify(response.data.user));
            }
            return response.data.user;
        } catch (error) {
            console.error("Failed to refresh user profile:", error);
            if (error.response?.status === 401) {
                logout();
            }
            throw error;
        }
    }, [logout]);

    const value = {
        user,
        token,
        isAuthenticated: !!token && !!user,
        loading,
        login,
        register,
        logout,
        refreshProfile
    };

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error("useAuth must be used within an AuthProvider");
    }
    return context;
};

export default AuthContext;
