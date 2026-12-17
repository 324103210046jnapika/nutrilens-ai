import axiosClient from "./axiosClient";

export const getNutritionProfile = async () => {
    const response = await axiosClient.get("/nutrition-profile");
    return response.data;
};

export const updateNutritionProfile = async (profileData) => {
    const response = await axiosClient.put("/nutrition-profile", profileData);
    return response.data;
};

export const deleteNutritionProfile = async () => {
    const response = await axiosClient.delete("/nutrition-profile");
    return response.data;
};
