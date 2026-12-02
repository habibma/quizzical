import assert from 'node:assert/strict';
import test from 'node:test';
import {
    calculateQuizResult,
    getTimeLimitSeconds,
    getQuestionSources,
    normalizeCustomQuestion,
    normalizeRepositoryQuestion,
    selectQuizQuestions,
} from './quizAttemptUtils.js';

test('resolves selected categories to their repository and category IDs', () => {
    const sources = getQuestionSources({
        content: {
            repositories: [12, 34],
            categories: ['12-5', '34-8'],
        },
    });

    test('uses all selected repositories when no categories were configured', () => {
        const sources = getQuestionSources({
            content: {
                repositories: [12, 34],
                categories: [],
            },
        });

        assert.deepEqual(sources, [
            { repositoryId: '12', categoryId: 'any' },
            { repositoryId: '34', categoryId: 'any' },
        ]);
    });

    assert.deepEqual(sources, [
        { repositoryId: '12', categoryId: '5' },
        { repositoryId: '34', categoryId: '8' },
    ]);
});

test('normalizes teacher questions using their selected correct option', () => {
    const question = normalizeCustomQuestion({
        id: 'custom-1',
        question: 'Choose one',
        type: 'multiple',
        options: ['A', 'B'],
        correctOption: 1,
    });

    test('normalizes teacher true-false questions using their selected answer', () => {
        const question = normalizeCustomQuestion({
            id: 'custom-bool',
            question: 'Is this true?',
            type: 'boolean',
            correctOption: 0,
        });

        assert.equal(question.answer, 'True');
        assert.deepEqual(question.options, ['True', 'False']);
    });

    assert.equal(question.answer, 'B');
    assert.deepEqual(question.options, ['A', 'B']);
});

test('normalizes repository questions with a separate answer field', () => {
    const question = normalizeRepositoryQuestion({
        id: 7,
        question: 'Choose one',
        answer: 'A',
        incorrectAnswers: ['B'],
    }, { repositoryId: '12', categoryId: '5' }, 0);

    assert.equal(question.id, 'repository-12-5-7');
    assert.deepEqual(question.options, ['A', 'B']);
});

test('selects the configured count in sequential order', () => {
    const quiz = {
        content: {
            questionCount: 2,
            questionSelection: 'sequential',
        },
    };
    const selected = selectQuizQuestions(quiz, [{ id: 1 }, { id: 2 }, { id: 3 }]);

    assert.deepEqual(selected.map(({ id }) => id), [1, 2]);
});

test('random selection takes the configured count from a shuffled pool', () => {
    const quiz = {
        content: {
            questionCount: 2,
            questionSelection: 'random',
        },
    };
    const selected = selectQuizQuestions(quiz, [{ id: 1 }, { id: 2 }, { id: 3 }], () => 0);

    assert.deepEqual(selected.map(({ id }) => id), [2, 3]);
});

test('rejects a quiz when its configured count cannot be met', () => {
    assert.throws(
        () => selectQuizQuestions({ content: { questionCount: 2 } }, [{ id: 1 }]),
        /only 1 are available/
    );
});

test('treats a zero time limit as unlimited and converts positive minutes to seconds', () => {
    assert.equal(getTimeLimitSeconds({ rules: { timeLimit: 0 } }), null);
    assert.equal(getTimeLimitSeconds({ rules: { timeLimit: 2 } }), 120);
});

test('scores wrong answers as penalties and counts skipped questions', () => {
    const result = calculateQuizResult([
        { id: '1', answer: 'A' },
        { id: '2', answer: 'B' },
        { id: '3', answer: 'C' },
    ], [
        { questionId: '1', answer: 'A' },
        { questionId: '2', answer: 'X' },
    ], {
        pointsCorrect: 2,
        pointsWrong: 1,
        pointsSkipped: 0,
        passingScore: 50,
    });

    assert.deepEqual(result, {
        correctCount: 1,
        incorrectCount: 1,
        skippedCount: 1,
        pointsEarned: 1,
        maxPoints: 6,
        percentage: 17,
        passed: false,
    });
});
