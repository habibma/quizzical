import { useEffect, useState } from 'react';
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
    const [reviewFilter, setReviewFilter] = useState('all');
    const percentage = questions.length ? Math.round((score / questions.length) * 100) : 0;
    const answerMap = new Map(answers.map(answer => [answer.questionId, answer.answer]));
    const reviewItems = questions.map((question, index) => {
        const selectedAnswer = answerMap.get(question.id);
        return {
            question,
            index,
            selectedAnswer,
            isCorrect: selectedAnswer === question.answer,
        };
    });
    const incorrectCount = reviewItems.filter(item => !item.isCorrect).length;
    const visibleReviewItems = reviewFilter === 'incorrect'
        ? reviewItems.filter(item => !item.isCorrect)
        : reviewItems;

    useEffect(() => {
        window.scrollTo(0, 0);
    }, []);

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
                <div className='result-score-summary'>
                    <div className='result-score-highlight'>
                        <span className='result-score-label'>Your score</span>
                        <strong className='result-score'>{score}<span>/{questions.length}</span></strong>
                        <span className='result-percentage'>{percentage}% correct</span>
                    </div>
                    <dl className='result-score-stats'>
                        <div>
                            <dt>Correct</dt>
                            <dd className='result-score-stats__correct'>{score}</dd>
                        </div>
                        <div>
                            <dt>To review</dt>
                            <dd className='result-score-stats__incorrect'>{incorrectCount}</dd>
                        </div>
                    </dl>
                </div>
                <progress
                    className='result-score-progress'
                    max={questions.length}
                    value={score}
                    aria-label={`${score} of ${questions.length} correct`}
                />
            </header>

            <div className='result-actions'>
                <Button onClick={playAgain} disabled={loading} className='btn btn-primary' text={loading ? 'Loading quiz...' : 'Try this quiz again'} />
                <Button onClick={() => navigate('/custom-quiz')} className='btn btn-secondary' text='Build another quiz' />
                <Button onClick={backHome} className='btn btn-secondary' text='Back to Home' />
            </div>
            {(replayError || (error && !loading)) && (
                <p className='result-error' role='alert'>{replayError || error}</p>
            )}

            <section className='result-review' aria-labelledby='result-review-title'>
                <div className='result-review__heading'>
                    <div>
                        <h2 id='result-review-title'>Answer review</h2>
                        <p>Open a question to see your answer and the correct one.</p>
                    </div>
                    <div className='result-review__filters' role='group' aria-label='Filter answer review'>
                        <button
                            type='button'
                            className={reviewFilter === 'all' ? 'is-active' : ''}
                            aria-pressed={reviewFilter === 'all'}
                            onClick={() => setReviewFilter('all')}
                        >
                            All <span>{questions.length}</span>
                        </button>
                        <button
                            type='button'
                            className={reviewFilter === 'incorrect' ? 'is-active' : ''}
                            aria-pressed={reviewFilter === 'incorrect'}
                            onClick={() => setReviewFilter('incorrect')}
                        >
                            To review <span>{incorrectCount}</span>
                        </button>
                    </div>
                </div>
                {visibleReviewItems.length ? (
                <ol>
                    {visibleReviewItems.map(({ question, index, selectedAnswer, isCorrect }) => {
                        return (
                            <li className={`result-review__item ${isCorrect ? 'result-review__item--correct' : 'result-review__item--incorrect'}`} key={question.id}>
                                <details>
                                    <summary>
                                        <span className='result-review__number'>Question {index + 1}</span>
                                        <span className='result-review__question'>{decode(question.question)}</span>
                                        <span className='result-review__status'>{isCorrect ? 'Correct' : 'Incorrect'}</span>
                                    </summary>
                                    <div className='result-review__answers'>
                                        <p>Your answer: <strong>{selectedAnswer ? decode(selectedAnswer) : 'Not answered'}</strong></p>
                                        {!isCorrect && <p>Correct answer: <strong>{decode(question.answer)}</strong></p>}
                                    </div>
                                </details>
                            </li>
                        );
                    })}
                </ol>
                ) : (
                    <p className='result-review__empty'>You got every question right. There is nothing to review.</p>
                )}
            </section>
        </section>
    )
}

export default Result
