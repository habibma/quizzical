import { useState, createContext, useContext } from 'react'
import { getCustomQuizQuestions } from '../../services/backendService.js'

const QuizContext = createContext()

export const QuizProvider = ({ children }) => {
    const [questions, setQuestions] = useState([])
    const [answers, setAnswers] = useState([])
    const [score, setScore] = useState(0)
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState(null)
    const [isQuizFinished, setIsQuizFinished] = useState(false)

    const fetchQuestions = async ({ categoryId, amount, difficulty, type }) => {
        setLoading(true)
        setError(null)

        try {
            const fetchedQuestions = await getCustomQuizQuestions(categoryId, { amount, difficulty, type })
            setQuestions(fetchedQuestions)
            setAnswers([])
            setScore(0)
        } catch (err) {
            setError(err.message)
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

    const checkAnswers = () => {
        const newScore = questions.reduce((acc, question) => {
            const userAnswer = answers.find(a => a.questionId === question.id)
            return userAnswer?.answer === question.answer ? acc + 1 : acc
        }, 0)
        setScore(newScore)
    }

    const resetQuiz = () => {
        setQuestions([])
        setAnswers([])
        setScore(0)
        setError(null)
        setIsQuizFinished(false)
    }

    const finishQuiz = () => {
        checkAnswers()
        setIsQuizFinished(true)
    }

    return (
        <QuizContext.Provider value={{
            questions,
            answers,
            score,
            loading,
            error,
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
