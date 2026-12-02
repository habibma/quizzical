import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import Button from '../../../components/ui/Button/Button'
import { useQuestions } from '../../../context/Admin/QuestionsContext'
import { useQuiz } from '../../../context/Admin/QuizContext'
import { getApiSourceQuestions } from '../../../services/backendService.js'
import Questionnaire from '../../Public/Quiz/Questionnaire'
import {
    calculateQuizResult,
    getQuestionCount,
    getQuestionSources,
    getTimeLimitSeconds,
    isStudentQuizAvailable,
    normalizeCustomQuestion,
    normalizeRepositoryQuestion,
    selectQuizQuestions,
    shuffleQuestionOptions,
} from './quizAttemptUtils.js'

import './StudentQuizTake.css'

const loadConfiguredQuestions = async (quiz, customQuestions) => {
    const questionCount = getQuestionCount(quiz)
    const sources = getQuestionSources(quiz)
    const customQuestionIds = [...new Set((quiz.content?.questionIds ?? []).map(String))]
    const customQuestionsById = new Map(
        customQuestions.map((question) => [String(question.id), question])
    )
    const selectedCustomQuestions = customQuestionIds.map((questionId) => {
        const question = customQuestionsById.get(questionId)
        if (!question) {
            throw new Error('A selected teacher question is no longer available. Ask the teacher to update the quiz.')
        }
        return normalizeCustomQuestion(question)
    })

    if (sources.length === 0 && selectedCustomQuestions.length === 0) {
        throw new Error('This quiz has no question sources. Ask the teacher to update the quiz.')
    }

    const difficulty = quiz.rules?.difficulty || 'any'
    const fetchSourceQuestions = async (source, amount) => {
        const questions = await getApiSourceQuestions(source.repositoryId, {
            amount,
            category: source.categoryId,
            difficulty,
            type: 'any',
        })

        if (!Array.isArray(questions)) {
            throw new Error('A selected question source returned invalid data.')
        }

        return questions
            .slice(0, amount)
            .map((question, index) => normalizeRepositoryQuestion(question, source, index))
    };

    let questionGroups;
    if (quiz.content?.questionSelection === 'sequential') {
        questionGroups = [];
        let remainingCount = questionCount;
        for (const source of sources) {
            if (remainingCount === 0) break;
            const questions = await fetchSourceQuestions(source, remainingCount);
            questionGroups.push(questions);
            remainingCount -= questions.length;
        }
    } else {
        questionGroups = await Promise.all(
            sources.map((source) => fetchSourceQuestions(source, questionCount))
        );
    }

    const pool = [...questionGroups.flat(), ...selectedCustomQuestions]
    return shuffleQuestionOptions(selectQuizQuestions(quiz, pool))
}

const formatTime = (seconds) => {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}:${String(remainingSeconds).padStart(2, '0')}`;
};

const StudentQuizTake = () => {
    const { quizId } = useParams()
    const navigate = useNavigate()
    const { quizzes } = useQuiz()
    const { customQuestions } = useQuestions()
    const quiz = useMemo(
        () => quizzes.find((item) => String(item.id) === String(quizId)),
        [quizzes, quizId]
    )

    const [questions, setQuestions] = useState([])
    const [answers, setAnswers] = useState([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const [timeLeft, setTimeLeft] = useState(null)
    const [isTaking, setIsTaking] = useState(false)
    const [isFinished, setIsFinished] = useState(false)
    const [timeExpired, setTimeExpired] = useState(false)
    const [result, setResult] = useState(null)

    useEffect(() => {
        let isCurrent = true
        setLoading(true)
        setError('')
        setQuestions([])
        setAnswers([])
        setTimeLeft(null)
        setIsTaking(false)
        setIsFinished(false)
        setTimeExpired(false)
        setResult(null)

        if (!isStudentQuizAvailable(quiz)) {
            setError('This quiz is not available.')
            setLoading(false)
            return () => {
                isCurrent = false
            }
        }

        const loadQuestions = async () => {
            try {
                const loadedQuestions = await loadConfiguredQuestions(quiz, customQuestions)
                if (!isCurrent) return

                setQuestions(loadedQuestions)
                setTimeLeft(getTimeLimitSeconds(quiz))
                setIsTaking(true)
            } catch (loadError) {
                if (isCurrent) {
                    setError(loadError.message || 'Unable to load this quiz.')
                }
            } finally {
                if (isCurrent) setLoading(false)
            }
        }

        loadQuestions()
        return () => {
            isCurrent = false
        }
    }, [quiz, customQuestions])

    const finishAttempt = useCallback(() => {
        if (isFinished) return
        setResult(calculateQuizResult(questions, answers, quiz?.rules))
        setIsFinished(true)
        setIsTaking(false)
    }, [answers, isFinished, questions, quiz])

    useEffect(() => {
        if (!isTaking || isFinished || timeLeft === null || timeLeft <= 0) return undefined

        const timer = window.setTimeout(() => {
            setTimeLeft((remaining) => Math.max(0, remaining - 1))
        }, 1000)

        return () => window.clearTimeout(timer)
    }, [isFinished, isTaking, timeLeft])

    useEffect(() => {
        if (!isTaking || isFinished || timeLeft !== 0) return
        setTimeExpired(true)
        finishAttempt()
    }, [finishAttempt, isFinished, isTaking, timeLeft])

    const selectAnswer = (questionId, answer) => {
        setAnswers((previousAnswers) => {
            const existingIndex = previousAnswers.findIndex((item) => item.questionId === questionId)
            if (existingIndex < 0) return [...previousAnswers, { questionId, answer }]

            const updatedAnswers = [...previousAnswers]
            updatedAnswers[existingIndex] = { questionId, answer }
            return updatedAnswers
        })
    }

    const answeredCount = questions.filter((question) =>
        answers.some((answer) => answer.questionId === question.id)
    ).length

    return (
        <main className="student-quiz-take">
            {loading ? (
                <section className="student-quiz-take__state" role="status">
                    <p>Loading quiz questions...</p>
                </section>
            ) : error ? (
                <section className="student-quiz-take__state student-quiz-take__state--error" role="alert">
                    <h1>Unable to start quiz</h1>
                    <p>{error}</p>
                    <Button className="btn-secondary" text="Back to quizzes" onClick={() => navigate('/student/quizzes')} />
                </section>
            ) : (
                <>
                    <header className="student-quiz-take__header">
                        <div>
                            <p className="student-quiz-take__eyebrow">Quiz in progress</p>
                            <h1>{quiz.general?.title || 'Untitled quiz'}</h1>
                            {quiz.general?.description && <p className="student-quiz-take__description">{quiz.general.description}</p>}
                        </div>
                        <div className="student-quiz-take__progress" aria-live="polite">
                            <span>{answeredCount} of {questions.length} answered</span>
                            {timeLeft !== null && !isFinished && <strong>Time left: {formatTime(timeLeft)}</strong>}
                            {timeExpired && <strong>Time is up. Your answers were submitted.</strong>}
                            <progress max={questions.length} value={answeredCount} aria-label={`${answeredCount} of ${questions.length} questions answered`} />
                        </div>
                    </header>

                    {isFinished && result && (
                        <section className={`student-quiz-result ${result.passed ? 'student-quiz-result--passed' : 'student-quiz-result--failed'}`} aria-live="polite">
                            <h2>{result.passed ? 'Quiz passed' : 'Quiz not passed'}</h2>
                            <p>{result.percentage}% · {result.correctCount} correct · {result.incorrectCount} incorrect · {result.skippedCount} skipped</p>
                            <p>
                                Points: {result.pointsEarned}
                                {result.maxPoints > 0 && ` / ${result.maxPoints}`}
                            </p>
                            <Button className="btn-secondary" text="Back to quizzes" onClick={() => navigate('/student/quizzes')} />
                        </section>
                    )}

                    <Questionnaire
                        questions={questions}
                        onChange={selectAnswer}
                        isQuizFinished={isFinished}
                        answers={answers}
                    />

                    {!isFinished && (
                        <div className="student-quiz-take__actions">
                            <Button className="btn-secondary" text="Leave quiz" onClick={() => navigate('/student/quizzes')} />
                            <Button className="btn-primary" text="Finish quiz" onClick={finishAttempt} />
                        </div>
                    )}
                </>
            )}
        </main>
    )
}

export default StudentQuizTake
