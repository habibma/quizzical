import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuiz } from "../../../context/Public/QuizContext";
import { useSettings } from "../../../context/Admin/SettingsContext";
import { useRepo } from "../../../context/Admin/ReposContext";
import { getActiveCategories } from "../../../services/backendService.js";
import Input from "../../../components/ui/Input";
import Button from "../../../components/ui/Button/Button";
import "./CustomQuiz.css";

const CustomQuiz = () => {
    const { loading, error, fetchQuestions, quizConfig } = useQuiz();
    const { settings } = useSettings();
    const { activeRepositories } = useRepo();
    const navigate = useNavigate();

    const [categories, setCategories] = useState([]);
    const [categoriesLoading, setCategoriesLoading] = useState(true);
    const [categoriesError, setCategoriesError] = useState(null);
    const [selectedCategory, setSelectedCategory] = useState(null);

    const [quizSettings, setQuizSettings] = useState(() => ({
        numberOfQuestions: quizConfig?.amount ?? settings.numQuestions,
        difficulty: quizConfig?.difficulty ?? settings.difficulty,
        questionType: quizConfig?.type ?? settings.questionType,
    }));

    useEffect(() => {
        window.scrollTo(0, 0);
        let isCurrent = true;
        getActiveCategories()
            .then((loadedCategories) => {
                if (isCurrent) setCategories(loadedCategories);
            })
            .catch((loadError) => {
                if (isCurrent) setCategoriesError(loadError.message || "Unable to load categories.");
            })
            .finally(() => {
                if (isCurrent) setCategoriesLoading(false);
            });
        return () => {
            isCurrent = false;
        };
    }, []);

    const allEnabledCategories = useMemo(() => {
        const availableSourceIds = new Set(activeRepositories.map((repository) => String(repository.id)));
        return categories
            .filter((category) => availableSourceIds.has(String(category.apiSourceId)))
            .map((category) => ({
                ...category,
                selectionKey: String(category.id),
            }));
    }, [activeRepositories, categories]);

    useEffect(() => {
        if (!quizConfig) return;
        const category = allEnabledCategories.find(item => String(item.id) === String(quizConfig.categoryId));
        if (category) setSelectedCategory(category);
    }, [allEnabledCategories, quizConfig]);

    const handleCategoryChange = (e) => {
        const selected = allEnabledCategories.find(
            category => category.selectionKey === e.target.value
        );

        setSelectedCategory(selected ?? null);
    };

    const handleSettingChange = (e) => {
        const { name, value } = e.target;

        setQuizSettings(prev => ({
            ...prev,
            [name]: value,
        }));
    };

    const startQuiz = async () => {
        if (!selectedCategory) return;

        const loaded = await fetchQuestions({
            categoryId: selectedCategory.id,
            amount: Math.min(50, Number(quizSettings.numberOfQuestions)),
            difficulty: quizSettings.difficulty,
            type: quizSettings.questionType,
        });

        if (loaded) navigate('/quiz');
    };

    return (
        <div className="container">
            <section className="custom-quiz">
                <header className="quiz-builder__header">
                    <p className="quiz-builder__eyebrow">Custom quiz</p>
                    <h1>Build your quiz</h1>
                    <p>Pick a subject, choose your challenge, and you&apos;re ready to begin.</p>
                </header>

                <div className="quiz-builder">
                    <div className="quiz-section">
                        <div className="section-title">
                            <span className="number">1</span>
                            <div>
                                <h2>Choose a Subject</h2>
                                <p>Select what you want to be tested on.</p>
                            </div>
                        </div>

                        <div className="subjects" role="radiogroup" aria-label="Choose a subject">
                            {categoriesLoading ? (
                                <p className="builder-state" role="status">Loading subjects...</p>
                            ) : categoriesError ? (
                                <p className="builder-state builder-state--error" role="alert">{categoriesError}</p>
                            ) : allEnabledCategories.length > 0 ? (
                                allEnabledCategories.map(category => (
                                    <Input
                                        className="subject"
                                        key={category.id}
                                        type="radio"
                                        label={<strong>{category.displayName}</strong>}
                                        name="category"
                                        id={`category-${category.id}`}
                                        radioValue={category.selectionKey}
                                        value={selectedCategory?.selectionKey ?? ""}
                                        onChange={handleCategoryChange}
                                    />
                                ))
                            ) : (
                                <p className="builder-state">No subjects are available right now.</p>
                            )}
                        </div>
                    </div>

                    <div className="quiz-section">
                        <div className="section-title">
                            <span className="number">2</span>
                            <div>
                                <h2>Quiz Settings</h2>
                                <p>Customize your challenge.</p>
                            </div>
                        </div>

                        <div className="quiz-settings">
                            <Input
                                type="number"
                                label="Number of Questions"
                                name="numberOfQuestions"
                                value={quizSettings.numberOfQuestions}
                                onChange={handleSettingChange}
                                min={1}
                                max={50}
                            />

                            <Input
                                as="select"
                                label="Difficulty"
                                name="difficulty"
                                value={quizSettings.difficulty}
                                onChange={handleSettingChange}
                                options={[
                                    { value: "any", label: "Any Difficulty" },
                                    { value: "easy", label: "Easy" },
                                    { value: "medium", label: "Medium" },
                                    { value: "hard", label: "Hard" },
                                ]}
                            />

                            <Input
                                as="select"
                                label="Question Type"
                                name="questionType"
                                value={quizSettings.questionType}
                                onChange={handleSettingChange}
                                options={[
                                    { value: "any", label: "Any Type" },
                                    { value: "multiple", label: "Multiple Choice" },
                                    { value: "boolean", label: "True / False" },
                                ]}
                            />
                        </div>
                    </div>

                    <div className="quiz-action">
                        {error && <p className="error" role="alert">{error}</p>}
                        <div className="quiz-action__summary" aria-live="polite">
                            <span className="quiz-action__label">
                                {selectedCategory ? "Your quiz" : "Ready when you are"}
                            </span>
                            <p className="quiz-summary">
                                {selectedCategory
                                    ? `${selectedCategory.displayName} · ${quizSettings.numberOfQuestions} questions · ${quizSettings.difficulty} · ${quizSettings.questionType}`
                                    : "Your selected subject and settings will appear here."}
                            </p>
                        </div>
                        <Button
                            className="btn btn-primary quiz-action__start"
                            disabled={!selectedCategory || loading || categoriesLoading}
                            onClick={startQuiz}
                            text={loading ? "Loading quiz..." : "Start quiz"}
                        />
                    </div>

                </div>
            </section>
        </div>
    );
};

export default CustomQuiz;