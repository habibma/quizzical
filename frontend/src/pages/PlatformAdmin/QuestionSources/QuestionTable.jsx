import QuestionState from './QuestionState';

const ApiQuestionsTable = ({ questions, loading, error, onRetry }) => {
    const formatDifficulty = (difficulty) => {
        const label = difficulty || 'unknown';
        return label.charAt(0).toUpperCase() + label.slice(1);
    };

    return (
        <table className='questions-table'>
            <thead>
                <tr>
                    <th>Question</th>
                    <th>Type</th>
                    <th>Difficulty</th>
                </tr>
            </thead>
            <tbody>
                {loading ? (
                    <tr>
                        <td colSpan="3"><QuestionState type="loading" message="Loading questions..." /></td>
                    </tr>
                ) : error ? (
                    <tr>
                        <td colSpan="3"><QuestionState type="error" message={error} onRetry={onRetry} /></td>
                    </tr>
                ) : questions.length === 0 ? (
                    <tr>
                        <td colSpan="3"><QuestionState type="empty" message="No questions match the current search or filters." /></td>
                    </tr>
                ) :
                    (
                        questions.map((question) => (
                            <tr key={question.id}>
                                <td className="question-text" title={question.question}>{question.question}</td>
                                <td>{question.type === 'boolean' ? 'True / False' : 'Multiple Choice'}</td>
                                <td>{formatDifficulty(question.difficulty)}</td>
                            </tr>
                        ))
                    )}
            </tbody>
        </table>
    );
}

export default ApiQuestionsTable;