import { useState, createContext, useContext } from 'react'
import { getCustomQuizQuestions } from '../../services/backendService.js'

const QuizContext = createContext()

const shuffleOptions = (options) => {
    const shuffled = [...options];
    for (let index = shuffled.length - 1; index > 0; index -= 1) {
        const swapIndex = Math.floor(Math.random() * (index + 1));
        [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
    }
    return shuffled;
};

export const QuizProvider = ({ children }) => {
    const [questions, setQuestions] = useState([])
    const [answers, setAnswers] = useState([])
    const [score, setScore] = useState(0)
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState(null)
    const [isQuizFinished, setIsQuizFinished] = useState(false)
    const [quizConfig, setQuizConfig] = useState(null)

    const fetchQuestions = async ({ categoryId, amount, difficulty, type }) => {
        setLoading(true)
        setError(null)

        try {
            const fetchedQuestions = await getCustomQuizQuestions(categoryId, { amount, difficulty, type })
            setQuestions(fetchedQuestions.map(question => ({
                ...question,
                options: shuffleOptions(question.options),
            })))
            setAnswers([])
            setScore(0)
            setIsQuizFinished(false)
            setQuizConfig({ categoryId, amount, difficulty, type })
        } catch (err) {
            setError(err.message || 'Unable to load quiz questions.')
            return false
        } finally {
            setLoading(false)
        }

        return true
    };

    const selectAnswer = (questionId, answer) => {
        setAnswers(prevAnswers => {
            const existingAnswerIndex = prevAnswers.findIndex(a => a.questionId === questionId)
            if (existingAnswerIndex !== -1) {
                const updatedAnswers = [...prevAnswers]
                updatedAnswers[existingAnswerIndex] = { questionId, answer }
                return updatedAnswers
            }
            return [...prevAnswers, { questionId, answer }]
        })
    }

    const finishQuiz = () => {
        const newScore = questions.reduce((acc, question) => {
            const userAnswer = answers.find(a => a.questionId === question.id)
            return userAnswer?.answer === question.answer ? acc + 1 : acc
        }, 0)
        setScore(newScore)
        setIsQuizFinished(true)
        return newScore
    }

    const resetQuiz = () => {
        setQuestions([])
        setAnswers([])
        setScore(0)
        setError(null)
        setIsQuizFinished(false)
        setQuizConfig(null)
    }

    return (
        <QuizContext.Provider value={{
            questions,
            answers,
            score,
            loading,
            error,
            quizConfig,
            fetchQuestions,
            selectAnswer,
            resetQuiz,
            isQuizFinished,
            finishQuiz,
        }}>
            {children}
        </QuizContext.Provider>
    )
}

export const useQuiz = () => {
    const context = useContext(QuizContext)
    if (!context) {
        throw new Error('useQuiz must be used within a QuizProvider')
    }
    return context
}
