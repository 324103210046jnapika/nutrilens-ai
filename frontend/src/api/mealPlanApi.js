import axiosClient from "./axiosClient";

export const getMealPlans = async () => {
    const response = await axiosClient.get("/meal-plans");
    return response.data;
};

export const getActiveMealPlan = async () => {
    const response = await axiosClient.get("/meal-plans/active");
    return response.data;
};

export const createMealPlan = async (planData) => {
    const response = await axiosClient.post("/meal-plans", planData);
    return response.data;
};

export const updateMealPlan = async (id, updateData) => {
    const response = await axiosClient.put(`/meal-plans/${id}`, updateData);
    return response.data;
};

export const deleteMealPlan = async (id) => {
    const response = await axiosClient.delete(`/meal-plans/${id}`);
    return response.data;
};
