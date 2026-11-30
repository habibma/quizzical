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
    const { loading, error, fetchQuestions } = useQuiz();
    const { settings } = useSettings();
    const { activeRepositories } = useRepo();
    const navigate = useNavigate();

    const [categories, setCategories] = useState([]);
    const [categoriesLoading, setCategoriesLoading] = useState(true);
    const [categoriesError, setCategoriesError] = useState(null);
    const [selectedCategory, setSelectedCategory] = useState(null);

    const [quizSettings, setQuizSettings] = useState({
        numberOfQuestions: settings.numQuestions,
        difficulty: settings.difficulty,
        questionType: settings.questionType,
    });

    useEffect(() => {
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
                repositoryId: category.apiSourceId,
                repositoryName: category.sourceDisplayName,
                selectionKey: String(category.id),
            }));
    }, [activeRepositories, categories]);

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

                <div className="quiz-builder">

                    {/* STEP 1 */}
                    <div className="quiz-section">
                        <div className="section-title">
                            <span className="number">1</span>
                            <div>
                                <h2>Choose a Subject</h2>
                                <p>Select what you want to be tested on.</p>
                            </div>
                        </div>

                        <div className="subjects">
                            {categoriesLoading ? (
                                <p className="info">Loading categories...</p>
                            ) : categoriesError ? (
                                <p className="error" role="alert">{categoriesError}</p>
                            ) : allEnabledCategories.length > 0 ? (
                                allEnabledCategories.map(category => (
                                    <Input
                                        className="subject"
                                        key={`${category.repositoryId}-${category.id}`}
                                        type="radio"
                                                    label={
                                                        <span>
                                                            <strong>{category.displayName}</strong>
                                                        </span>
                                                    }
                                        name="category"
                                        id={`${category.repositoryId}-${category.id}`}
                                                    radioValue={category.selectionKey}
                                                    value={selectedCategory?.selectionKey ?? ""}
                                        onChange={handleCategoryChange}
                                    />
                                ))
                            ) : (
                                <p className="info">
                                    No categories available.
                                </p>
                            )}
                        </div>
                    </div>


                    {/* STEP 2 */}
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


                    {/* ACTION */}
                    <div className="quiz-action">
                        {error && <p className="error" role="alert">{error}</p>}
                        {!selectedCategory && !error && (
                            <p className="error">
                                Select a subject to start your quiz.
                            </p>
                        )}

                        <Button
                            disabled={!selectedCategory || loading}
                            onClick={startQuiz}
                            text={loading ? "Loading Quiz..." : "Start Quiz →"}
                        />
                        {selectedCategory && (
                            <p className="quiz-summary">
                                {selectedCategory.displayName} · {selectedCategory.repositoryName} · {quizSettings.numberOfQuestions} questions · {quizSettings.difficulty} · {quizSettings.questionType}
                            </p>
                        )}
                    </div>

                </div>
            </section>
        </div>
    );
};

export default CustomQuiz;