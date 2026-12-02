const asText = (value) => (
    typeof value === 'string' || typeof value === 'number'
        ? String(value).trim()
        : ''
);

const shuffle = (items) => {
    const shuffled = [...items];
    for (let index = shuffled.length - 1; index > 0; index -= 1) {
        const swapIndex = Math.floor(Math.random() * (index + 1));
        [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
    }
    return shuffled;
};

const toNonNegativeNumber = (value, fallback) => {
    const number = Number(value);
    return Number.isFinite(number) && number >= 0 ? number : fallback;
};

export const isStudentQuizAvailable = (quiz) => {
    const status = quiz?.access?.status ?? (quiz?.isPublished ? 'published' : 'draft');
    const visibility = quiz?.access?.visibility ?? 'class';
    return status === 'published' && visibility !== 'private';
};

export const getQuestionCount = (quiz) => {
    const count = Number(quiz?.content?.questionCount);
    if (!Number.isInteger(count) || count < 1) {
        throw new Error('This quiz has an invalid question count. Ask the teacher to update it.');
    }
    return count;
};

export const getQuestionSources = (quiz) => {
    const repositories = (quiz.content?.repositories ?? []).map(String);
    const categories = (quiz.content?.categories ?? []).map(String);
    const sources = categories.length
        ? categories.map((category) => {
            const repositoryId = repositories.find((id) => category.startsWith(`${id}-`));
            if (repositoryId) {
                return {
                    repositoryId,
                    categoryId: category.slice(repositoryId.length + 1),
                };
            }

            if (repositories.length === 1) {
                return { repositoryId: repositories[0], categoryId: category };
            }

            const separator = category.indexOf('-');
            if (separator > 0) {
                return {
                    repositoryId: category.slice(0, separator),
                    categoryId: category.slice(separator + 1),
                };
            }

            throw new Error('A selected category is missing its repository. Ask the teacher to update the quiz.');
        })
        : repositories.map((repositoryId) => ({ repositoryId, categoryId: 'any' }));

    const uniqueSources = new Map();
    sources.forEach((source) => {
        if (!source.repositoryId || !source.categoryId) {
            throw new Error('A selected question source is incomplete. Ask the teacher to update the quiz.');
        }
        uniqueSources.set(`${source.repositoryId}:${source.categoryId}`, source);
    });

    return [...uniqueSources.values()];
};

export const normalizeCustomQuestion = (question) => {
    if (!question || typeof question !== 'object') {
        throw new Error('A selected teacher question is incomplete. Ask the teacher to update it.');
    }

    const options = question.type === 'boolean'
        ? ['True', 'False']
        : (Array.isArray(question.options) ? question.options.map(asText).filter(Boolean) : []);
    const rawCorrectOption = question.correctOption;
    const correctOption = rawCorrectOption !== null && rawCorrectOption !== undefined && rawCorrectOption !== ''
        ? Number(rawCorrectOption)
        : -1;
    const answer = asText(
        question.answer
        ?? question.correctAnswer
        ?? (Number.isInteger(correctOption) ? options[correctOption] : '')
    );
    const questionText = asText(question.question);

    if (!question.id || !questionText || !answer || options.length < 2) {
        throw new Error('A selected teacher question is incomplete. Ask the teacher to update it.');
    }

    const normalizedOptions = options.includes(answer) ? options : [answer, ...options];
    return {
        id: `custom-${question.id}`,
        question: questionText,
        answer,
        options: normalizedOptions,
    };
};

export const normalizeRepositoryQuestion = (question, source, index) => {
    if (!question || typeof question !== 'object') {
        throw new Error('A selected question source returned incomplete question data.');
    }

    const correctAnswer = question.answer ?? question.correctAnswer ?? question.correct_answer;
    const incorrectAnswers = Array.isArray(question.incorrectAnswers)
        ? question.incorrectAnswers
        : Array.isArray(question.incorrect_answers)
            ? question.incorrect_answers
            : [];
    const rawOptions = Array.isArray(question.options) && question.options.length > 0
        ? question.options
        : [
            correctAnswer,
            ...incorrectAnswers,
        ];
    const options = rawOptions.map(asText).filter(Boolean);
    const rawCorrectOption = question.correctOption;
    const correctOption = rawCorrectOption !== null && rawCorrectOption !== undefined && rawCorrectOption !== ''
        ? Number(rawCorrectOption)
        : -1;
    const answer = asText(correctAnswer ?? (Number.isInteger(correctOption) ? rawOptions[correctOption] : ''));
    const questionText = asText(question.question);

    if (!questionText || !answer || options.length < 2) {
        throw new Error('A selected question source returned incomplete question data.');
    }

    const normalizedOptions = options.includes(answer) ? options : [answer, ...options];
    const questionId = question.id ?? index;
    return {
        id: `repository-${source.repositoryId}-${source.categoryId}-${questionId}`,
        question: questionText,
        answer,
        options: normalizedOptions,
    };
};

export const selectQuizQuestions = (quiz, questionPool, random = Math.random) => {
    const count = getQuestionCount(quiz);
    if (questionPool.length < count) {
        throw new Error(`This quiz needs ${count} questions, but only ${questionPool.length} are available. Ask the teacher to update the quiz.`);
    }

    const orderedPool = quiz.content?.questionSelection === 'sequential'
        ? questionPool
        : shuffleWithRandom(questionPool, random);
    return orderedPool.slice(0, count);
};

const shuffleWithRandom = (items, random) => {
    const shuffled = [...items];
    for (let index = shuffled.length - 1; index > 0; index -= 1) {
        const swapIndex = Math.floor(random() * (index + 1));
        [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
    }
    return shuffled;
};

export const shuffleQuestionOptions = (questions) => questions.map((question) => ({
    ...question,
    options: shuffle(question.options),
}));

export const getTimeLimitSeconds = (quiz) => {
    const minutes = toNonNegativeNumber(quiz.rules?.timeLimit, 0);
    return minutes > 0 ? Math.floor(minutes * 60) : null;
};

export const calculateQuizResult = (questions, answers, rules = {}) => {
    const answerByQuestionId = new Map(answers.map(({ questionId, answer }) => [questionId, answer]));
    let correctCount = 0;
    let incorrectCount = 0;
    let skippedCount = 0;

    questions.forEach((question) => {
        if (!answerByQuestionId.has(question.id)) {
            skippedCount += 1;
        } else if (answerByQuestionId.get(question.id) === question.answer) {
            correctCount += 1;
        } else {
            incorrectCount += 1;
        }
    });

    const pointsCorrect = toNonNegativeNumber(rules.pointsCorrect, 1);
    const pointsWrong = toNonNegativeNumber(rules.pointsWrong, 0);
    const pointsSkipped = toNonNegativeNumber(rules.pointsSkipped, 0);
    const pointsEarned = correctCount * pointsCorrect
        - incorrectCount * pointsWrong
        + skippedCount * pointsSkipped;
    const maxPoints = questions.length * Math.max(pointsCorrect, pointsSkipped);
    const percentage = maxPoints > 0
        ? Math.max(0, Math.min(100, Math.round((pointsEarned / maxPoints) * 100)))
        : Math.round((correctCount / questions.length) * 100);
    const passingScore = toNonNegativeNumber(rules.passingScore, 0);

    return {
        correctCount,
        incorrectCount,
        skippedCount,
        pointsEarned,
        maxPoints,
        percentage,
        passed: percentage >= passingScore,
    };
};
