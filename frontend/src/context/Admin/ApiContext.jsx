import { createContext, useContext, useEffect, useState } from "react";
import {
    createApiSource,
    deleteApiSource,
    getApiSources,
    updateApiSource,
} from "../../services/backendService.js";

const ApiContext = createContext();

export function ApiProvider({ children }) {
    const [apis, setApis] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        let isCurrent = true;
        getApiSources()
            .then((sources) => {
                if (!Array.isArray(sources)) {
                    throw new Error("The API returned an invalid source list.");
                }
                if (isCurrent) setApis(sources);
            })
            .catch((loadError) => {
                if (isCurrent) setError(loadError.message || "Unable to load API sources.");
            })
            .finally(() => {
                if (isCurrent) setLoading(false);
            });
        return () => {
            isCurrent = false;
        };
    }, []);

    const addApi = async (source) => {
        setError(null);
        try {
            const created = await createApiSource(source);
            setApis((previous) => [
                ...previous.map((api) => ({
                    ...api,
                    isDefault: created.isDefault ? false : api.isDefault,
                })),
                created,
            ]);
            return created;
        } catch (saveError) {
            setError(saveError.message || "Unable to add API source.");
            throw saveError;
        }
    };

    const updateApi = async (id, source) => {
        setError(null);
        try {
            const updated = await updateApiSource(id, source);
            setApis((previous) => previous.map((api) => (
                api.id === updated.id
                    ? updated
                    : { ...api, isDefault: updated.isDefault ? false : api.isDefault }
            )));
            return updated;
        } catch (saveError) {
            setError(saveError.message || "Unable to update API source.");
            throw saveError;
        }
    };

    const removeApi = async (id) => {
        setError(null);
        try {
            const remaining = await deleteApiSource(id);
            setApis(remaining);
        } catch (deleteError) {
            setError(deleteError.message || "Unable to delete API source.");
            throw deleteError;
        }
    };

    const getApiById = (id) => apis.find((api) => String(api.id) === String(id)) || null;

    return (
        <ApiContext.Provider value={{
            apis,
            loading,
            error,
            addApi,
            updateApi,
            removeApi,
            getApiById,
        }}>
            {children}
        </ApiContext.Provider>
    );
}

export function useApi() {
    const context = useContext(ApiContext);
    if (!context) {
        throw new Error("useApi must be used within an ApiProvider");
    }
    return context;
}
