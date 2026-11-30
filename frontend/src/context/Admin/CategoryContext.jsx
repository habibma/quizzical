import { createContext, useCallback, useContext, useState } from "react";
import {
    getCategoriesForApiSource,
    importApiSourceCategories,
    setCategoriesEnabled as setCategoriesEnabledRequest,
    updateCategory as updateCategoryRequest,
} from "../../services/backendService.js";
import { useApi } from "./ApiContext.jsx";

const CategoryContext = createContext();

const normalizeCategory = (category) => ({
    ...category,
    id: Number(category.id),
    apiName: category.apiName ?? category.name,
    displayName: category.displayName ?? category.name,
    enabled: category.enabled ?? true,
    icon: category.icon ?? " ",
    color: category.color ?? "#6366f1",
    displayOrder: Number.isFinite(Number(category.displayOrder)) ? Number(category.displayOrder) : 0,
});

export function CategoryProvider({ children }) {
    const [selectedSourceId, setSelectedSourceId] = useState(null);
    const [categoriesBySource, setCategoriesBySource] = useState({});
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const { apis } = useApi();

    const loadCategories = useCallback(async (sourceId) => {
        if (!sourceId) return [];
        setLoading(true);
        setError(null);
        try {
            const categories = (await getCategoriesForApiSource(sourceId)).map(normalizeCategory);
            setCategoriesBySource((previous) => ({
                ...previous,
                [String(sourceId)]: categories,
            }));
            return categories;
        } catch (loadError) {
            setError(loadError.message || "Unable to load categories.");
            return [];
        } finally {
            setLoading(false);
        }
    }, []);

    const getCategoriesForApi = (apiId) => loadCategories(apiId);
    const getCategoriesForRepository = (repositoryId) => loadCategories(repositoryId);

    const updateCachedCategory = (sourceId, category) => {
        setCategoriesBySource((previous) => ({
            ...previous,
            [String(sourceId)]: (previous[String(sourceId)] ?? []).map((item) => (
                item.id === category.id ? normalizeCategory(category) : item
            )),
        }));
    };

    const toggleCategory = async (sourceId, categoryId) => {
        const category = categoriesBySource[String(sourceId)]?.find((item) => item.id === categoryId);
        if (!category) return;
        setError(null);
        try {
            const updated = await updateCategoryRequest(categoryId, { enabled: !category.enabled });
            updateCachedCategory(sourceId, updated);
        } catch (updateError) {
            setError(updateError.message || "Unable to update category.");
            throw updateError;
        }
    };

    const setCategoriesEnabled = async (sourceId, categoryIds, enabled) => {
        if (!categoryIds.length) return;
        setError(null);
        try {
            const updated = await setCategoriesEnabledRequest(categoryIds, enabled);
            const ids = new Set(updated.map((category) => category.id));
            setCategoriesBySource((previous) => ({
                ...previous,
                [String(sourceId)]: (previous[String(sourceId)] ?? []).map((category) => (
                    ids.has(category.id) ? { ...category, enabled } : category
                )),
            }));
        } catch (updateError) {
            setError(updateError.message || "Unable to update categories.");
            throw updateError;
        }
    };

    const importCategories = async (sourceId, importedCategories) => {
        setError(null);
        try {
            await importApiSourceCategories(sourceId, importedCategories);
            return await loadCategories(sourceId);
        } catch (importError) {
            setError(importError.message || "Unable to import categories.");
            throw importError;
        }
    };

    const updateCategoryDetails = async (id, details) => {
        setError(null);
        try {
            const updated = await updateCategoryRequest(id, details);
            updateCachedCategory(selectedSourceId, updated);
        } catch (updateError) {
            setError(updateError.message || "Unable to update category.");
            throw updateError;
        }
    };

    const renameCategory = async (id, displayName) => updateCategoryDetails(id, { displayName });

    const selectSource = (sourceId) => {
        const normalizedSourceId = sourceId ? String(sourceId) : null;
        setSelectedSourceId(normalizedSourceId);
        return getCategoriesForRepository(normalizedSourceId);
    };

    const selectApi = (apiId) => {
        const normalizedApiId = apiId ? String(apiId) : null;
        setSelectedSourceId(normalizedApiId);
        return getCategoriesForApi(normalizedApiId);
    };

    const getActiveCategories = (sourceIds) => {
        const ids = sourceIds?.map(String) ?? Object.keys(categoriesBySource);
        return ids.flatMap((sourceId) => (
            (categoriesBySource[sourceId] ?? [])
                .filter((category) => category.enabled)
                .map((category) => ({ ...category, sourceId }))
        ));
    };

    return (
        <CategoryContext.Provider value={{
            categoriesBySource,
            loading,
            error,
            selectedSourceId,
            selectSource,
            selectApi,
            toggleCategory,
            setCategoriesEnabled,
            importCategories,
            updateCategoryDetails,
            renameCategory,
            updateCategoryName: renameCategory,
            getCategoriesForRepository,
            getCategoriesForApi,
            getActiveCategories,
            apis,
        }}>
            {children}
        </CategoryContext.Provider>
    );
}

export function useCategories() {
    const context = useContext(CategoryContext);
    if (!context) {
        throw new Error("useCategories must be used within a CategoryProvider");
    }
    return context;
}
