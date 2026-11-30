import { useState, useContext, createContext, useEffect } from 'react';
import {
    getApiSourceQuestions,
    getCategoriesForApiSource,
} from '../../services/backendService.js';

const QuestionsContext = createContext();

export const QuestionsProvider = ({ children }) => {

    const [questions, setQuestions] = useState([]);
    const [customQuestions, setCustomQuestions] = useState(() => {
        try {
            const storedQuestions = localStorage.getItem('customQuestions');
            return storedQuestions ? JSON.parse(storedQuestions) : [];
        } catch {
            return [];
        }
    });
    const [visibilityMap, setVisibilityMap] = useState(() => {
        try {
            const storedVisibility = localStorage.getItem('questionVisibility');
            return storedVisibility ? JSON.parse(storedVisibility) : {};
        } catch {
            return {};
        }
    });
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const fetchQuestions = async (repository, params) => {
        setLoading(true);
        setError(null);

        try {
            const fetchedQuestions = await getApiSourceQuestions(repository.apiId ?? repository.id, params);
            setQuestions(fetchedQuestions);
        } catch (err) {
            setError(err.message || 'Unable to load questions.');
        } finally {
            setLoading(false);
        }
    };

    const fetchCategories = async (repository) => {
        setLoading(true);
        setError(null);

        try {
            const categories = await getCategoriesForApiSource(repository.apiId ?? repository.id);
            return categories;
        } catch (err) {
            setError(err.message || 'Unable to load categories.');
            return [];
        } finally {
            setLoading(false);
        }
    };

    const addQuestion = (question) => {
        setCustomQuestions(prevQuestions => [...prevQuestions, { ...question, id: Date.now().toString() }]);
    };
    const deleteQuestion = (id) => {
        setCustomQuestions(prevQuestions => prevQuestions.filter(q => q.id !== id));
    };
    const updateQuestion = (updatedQuestion) => {
        setCustomQuestions(prevQuestions => prevQuestions.map(q => q.id === updatedQuestion.id ? updatedQuestion : q));
    };

    const deleteQuestions = (ids) => {
        setCustomQuestions(prevQuestions => prevQuestions.filter(question => !ids.includes(question.id)));
    };

    const setQuestionVisibility = (ids, isVisible) => {
        setVisibilityMap(prevVisibility => ids.reduce((nextVisibility, id) => ({
            ...nextVisibility,
            [id]: isVisible,
        }), prevVisibility));
    };

    useEffect(() => {
        localStorage.setItem('customQuestions', JSON.stringify(customQuestions));
    }, [customQuestions]);

    useEffect(() => {
        localStorage.setItem('questionVisibility', JSON.stringify(visibilityMap));
    }, [visibilityMap]);

    return (
        <QuestionsContext.Provider
            value={{
                questions,
                loading,
                error,
                fetchQuestions,
                customQuestions,
                addQuestion,
                updateQuestion,
                deleteQuestion,
                deleteQuestions,
                visibilityMap,
                setQuestionVisibility,
                fetchCategories,
            }}
        >
            {children}
        </QuestionsContext.Provider>
    );
};

export function useQuestions() {
    const context = useContext(QuestionsContext);

    if (!context) {
        throw new Error('useQuestions must be used within a QuestionsProvider');
    }
    return context;
}
