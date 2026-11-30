import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuiz } from '../../../context/Public/QuizContext.jsx'
import { useSettings } from '../../../context/Admin/SettingsContext.jsx'
import Questionnaire from './Questionnaire'
import Button from "../../../components/ui/Button/Button"

import './Quiz.css'

function Quiz() {

  const { questions, answers, loading, error, selectAnswer, finishQuiz, isQuizFinished } = useQuiz();
  const { quizPresentationMode, quizPresentationModeLoading } = useSettings();
  const navigate = useNavigate();
  const [validationMessage, setValidationMessage] = useState('');
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const questionHeadingRef = useRef(null);
  const isOneAtATime = quizPresentationMode === 'one_at_a_time';

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    if (isOneAtATime) questionHeadingRef.current?.focus();
  }, [currentQuestionIndex, isOneAtATime]);

  const handleSelect = (questionId, answerId) => {
    selectAnswer(questionId, answerId);
    setValidationMessage('');
  };

  const answeredCount = questions.filter(question =>
    answers.some(answer => answer.questionId === question.id)
  ).length;

  const handleFinishQuiz = () => {
    const unansweredCount = questions.length - answeredCount;

    if (unansweredCount > 0) {
      setValidationMessage(`Answer ${unansweredCount} remaining ${unansweredCount === 1 ? 'question' : 'questions'} before finishing the quiz.`);
      return;
    }

    setValidationMessage('');
    finishQuiz();
    navigate('/result');
  }

  const hasQuestions = !loading && !error && questions.length > 0;

  return (
    <main className={`quiz-page ${isOneAtATime ? 'quiz-page--single' : 'quiz-page--all'}`}>
      <header className='quiz-page__header'>
        <div>
          <p className='quiz-page__eyebrow'>Quiz in progress</p>
          <h1>Test your knowledge</h1>
        </div>
        {hasQuestions && (
          <div className='quiz-progress-summary'>
            <div className='quiz-progress-summary__labels' aria-live='polite'>
              <span>{isOneAtATime ? `Question ${currentQuestionIndex + 1} of ${questions.length}` : 'Your progress'}</span>
              <strong>{answeredCount} of {questions.length} answered</strong>
            </div>
            <progress
              className='quiz-progress-track'
              max={questions.length}
              value={isOneAtATime ? currentQuestionIndex + 1 : answeredCount}
              aria-label={isOneAtATime
                ? `Question ${currentQuestionIndex + 1} of ${questions.length}`
                : `${answeredCount} of ${questions.length} questions answered`}
            />
          </div>
        )}
      </header>

      {loading || quizPresentationModeLoading ? (
        <div className='quiz-state' role='status'>
          <p>{loading ? 'Loading questions...' : 'Loading quiz settings...'}</p>
        </div>
      ) : error ? (
        <div className='quiz-state quiz-state--error' role='alert'>
          <h2>We could not load this quiz</h2>
          <p>{error}</p>
          <Button type='button' className='btn btn-secondary' onClick={() => navigate('/custom-quiz')}>
            Back to quiz builder
          </Button>
        </div>
      ) : !hasQuestions ? (
        <div className='quiz-state'>
          <h2>No questions available</h2>
          <p>Choose a subject and settings to build a quiz.</p>
          <Button type='button' className='btn btn-primary' onClick={() => navigate('/custom-quiz')}>
            Build a quiz
          </Button>
        </div>
      ) : (
        <>
        <Questionnaire
          questions={isOneAtATime ? [questions[currentQuestionIndex]] : questions}
          onChange={handleSelect}
          isQuizFinished={isQuizFinished}
          answers={answers}
          questionNumberOffset={isOneAtATime ? currentQuestionIndex : 0}
          headingRef={isOneAtATime ? questionHeadingRef : undefined}
        />
        {validationMessage && (
          <p className='quiz-validation' role='alert'>{validationMessage}</p>
        )}
        <div className={`action-buttons quiz-controls ${isOneAtATime ? 'quiz-controls--single' : 'quiz-controls--all'}`}>
          {isOneAtATime && (
            <Button
              onClick={() => setCurrentQuestionIndex(index => Math.max(0, index - 1))}
              disabled={currentQuestionIndex === 0}
              className='btn btn-secondary'
              text='Previous'
            />
          )}
          {isOneAtATime && currentQuestionIndex < questions.length - 1 ? (
            <Button
              onClick={() => setCurrentQuestionIndex(index => Math.min(questions.length - 1, index + 1))}
              className='btn btn-primary'
              text='Next'
            />
          ) : (
            <Button
              onClick={handleFinishQuiz}
              className='btn btn-primary'
              text='Finish quiz'
            />
          )}
        </div>
        </>
      )}
    </main>
  )
}

export default Quiz