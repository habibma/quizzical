import { createContext, useContext, useState, useEffect } from 'react';
import { useApi } from './ApiContext.jsx';
import { testApiSource } from '../../services/backendService.js';

const ReposContext = createContext();
const ACTIVE_REPOSITORIES_KEY = 'activeRepositories';
const ACTIVE_REPOSITORIES_INITIALIZED_KEY = 'activeRepositoriesInitialized';

// helper function to transform API data into repository format
const transformApiToRepository = (api) => {
    return {
        id: api.id,
        apiId: api.id,

        title: api.displayName ?? api.name,
        description: api.description ?? "No description available.",

        baseUrl: api.baseUrl,

        isActive: api.enabled,

        endpoints: api.endpoints?.map(endpoint => ({
            id: endpoint.id,
            name: endpoint.name,
            description: endpoint.description,
            path: endpoint.path,
            method: endpoint.method,
        })),

        adaptor: api.adaptor ?? null,
    };
};

export const ReposProvider = ({ children }) => {

    const [repositories, setRepositories] = useState([]);
    const [repositoriesInitialized, setRepositoriesInitialized] = useState(false);
    const [healthByRepository, setHealthByRepository] = useState({});
    const { apis, loading: apiSourcesLoading } = useApi();

    const toggleRepository = (id) => {
        setRepositories(prevRepos => {
            const updatedRepos = prevRepos.map(repo => {
                if (String(repo.id) === String(id)) {
                    return { ...repo, isActive: !repo.isActive };
                }
                return repo;
            });
            return updatedRepos;
        });
    };

    useEffect(() => {
        if (apiSourcesLoading) return;
        if (apis.length === 0) {
            setRepositories([]);
            setRepositoriesInitialized(false);
            return;
        }

        let storedActiveIds = null;
        try {
            const storedValue = localStorage.getItem(ACTIVE_REPOSITORIES_KEY);
            const parsedValue = storedValue === null ? null : JSON.parse(storedValue);
            storedActiveIds = Array.isArray(parsedValue) ? parsedValue.map(String) : null;
        } catch {
            storedActiveIds = null;
        }

        const hasSavedSource = storedActiveIds?.some(id => apis.some(api => String(api.id) === String(id)));
        const hasInitializedPreferences = localStorage.getItem(ACTIVE_REPOSITORIES_INITIALIZED_KEY) === 'true';
        const useStoredPreferences = hasInitializedPreferences
            ? storedActiveIds?.length === 0 || hasSavedSource
            : Boolean(hasSavedSource);
        const newRepositories = apis.filter(api => api.enabled && api.availableToTeachers !== false).map(api => ({
            ...transformApiToRepository(api),
            isActive: useStoredPreferences
                ? storedActiveIds.includes(String(api.id))
                : api.enabled,
        }));
        setRepositories(newRepositories);
        setRepositoriesInitialized(true);
        localStorage.setItem(ACTIVE_REPOSITORIES_INITIALIZED_KEY, 'true');
    }, [apis, apiSourcesLoading]);

    useEffect(() => {
        if (!repositoriesInitialized || apiSourcesLoading || apis.length === 0) return;
        localStorage.setItem(
            ACTIVE_REPOSITORIES_KEY,
            JSON.stringify(repositories.filter(repo => repo.isActive).map(repo => String(repo.id)))
        );
    }, [apis.length, apiSourcesLoading, repositories, repositoriesInitialized]);

    const testRepository = async (repository) => {
        const endpoint = repository.endpoints?.find(item => item.method === 'GET') || repository.endpoints?.[0];

        if (!endpoint) {
            setHealthByRepository(prev => ({ ...prev, [repository.id]: { status: 'warning', message: 'No endpoint configured.' } }));
            return;
        }

        setHealthByRepository(prev => ({ ...prev, [repository.id]: { status: 'checking', message: 'Checking connection...' } }));

        try {
            await testApiSource(repository.apiId);
            setHealthByRepository(prev => ({ ...prev, [repository.id]: { status: 'healthy', message: 'Connection healthy.' } }));
        } catch (error) {
            setHealthByRepository(prev => ({ ...prev, [repository.id]: { status: 'offline', message: error.message } }));
        }
    };

    const activeRepositories = repositories.filter(repo => repo.isActive);


    const value = {
        repositories,
        activeRepositories,
        toggleRepository,
        healthByRepository,
        testRepository,
    };

    return (
        <ReposContext.Provider value={value}>
            {children}
        </ReposContext.Provider>
    );
};

export const useRepo = () => {
    const context = useContext(ReposContext);
    if (!context) {
        throw new Error('useRepo must be used within a ReposProvider');
    }
    return context;
};

export default ReposContext;