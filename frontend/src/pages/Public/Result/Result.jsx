import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuiz } from '../../../context/Public/QuizContext.jsx';
import { decode } from 'html-entities';

import Button from "../../../components/ui/Button/Button";

import "./Result.css"

const Result = () => {

    const {
        score,
        questions,
        answers,
        quizConfig,
        fetchQuestions,
        loading,
        error,
        isQuizFinished,
        resetQuiz,
    } = useQuiz();
    const navigate = useNavigate();
    const [replayError, setReplayError] = useState('');
    const percentage = questions.length ? Math.round((score / questions.length) * 100) : 0;
    const answerMap = new Map(answers.map(answer => [answer.questionId, answer.answer]));

    const backHome = () => {
        resetQuiz();
        navigate('/');
    }

    const playAgain = async () => {
        if (!quizConfig) {
            navigate('/custom-quiz');
            return;
        }

        setReplayError('');
        const loaded = await fetchQuestions(quizConfig);
        if (loaded) navigate('/quiz');
        else setReplayError('Unable to start another quiz. Please try again.');
    }

    if (!questions.length || !isQuizFinished) {
        return (
            <section className='result-page'>
                <h1>Quiz results</h1>
                <p>{questions.length ? 'Finish the quiz to see your results.' : 'No completed quiz is available to review.'}</p>
                <Button onClick={() => navigate('/custom-quiz')} text='Build a quiz' />
                <Button onClick={backHome} text='Back to Home' />
            </section>
        );
    }

    return (
        <section className='result-page'>
            <header className='result-header'>
                <p className='result-eyebrow'>Quiz complete</p>
                <h1>Quiz results</h1>
                <p className='result-score'>You scored <strong>{score}/{questions.length}</strong></p>
                <p className='result-percentage'>{percentage}% correct</p>
            </header>

            <div className='result-actions'>
                <Button onClick={playAgain} disabled={loading} text={loading ? 'Loading quiz...' : 'Try this quiz again'} />
                <Button onClick={() => navigate('/custom-quiz')} className='btn btn-secondary' text='Build another quiz' />
                <Button onClick={backHome} className='btn btn-secondary' text='Back to Home' />
            </div>
            {(replayError || (error && !loading)) && (
                <p className='result-error' role='alert'>{replayError || error}</p>
            )}

            <section className='result-review' aria-labelledby='result-review-title'>
                <h2 id='result-review-title'>Answer review</h2>
                <ol>
                    {questions.map((question, index) => {
                        const selectedAnswer = answerMap.get(question.id);
                        const isCorrect = selectedAnswer === question.answer;
                        return (
                            <li className={`result-review__item ${isCorrect ? 'result-review__item--correct' : 'result-review__item--incorrect'}`} key={question.id}>
                                <h3>Question {index + 1}: {decode(question.question)}</h3>
                                <p className='result-review__status'>{isCorrect ? 'Correct' : 'Incorrect'}</p>
                                <p>Your answer: <strong>{selectedAnswer ? decode(selectedAnswer) : 'Not answered'}</strong></p>
                                {!isCorrect && <p>Correct answer: <strong>{decode(question.answer)}</strong></p>}
                            </li>
                        );
                    })}
                </ol>
            </section>
        </section>
    )
}

export default Result
