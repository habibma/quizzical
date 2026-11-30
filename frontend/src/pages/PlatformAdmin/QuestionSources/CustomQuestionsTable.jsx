import ActionButton from '../../../components/ui/ActionButton/ActionButton';

const CustomQuestionsTable = ({ customQuestions, onEdit, onDelete, selectedIds, onSelect }) => {
  const allSelected = customQuestions.length > 0 && customQuestions.every((question) => selectedIds.includes(String(question.id)));

  return (
    <table className='questions-table'>
      <thead>
        <tr>
          <th className="question-select-column">
            <input
              type="checkbox"
              aria-label="Select all custom questions"
              checked={allSelected}
              onChange={(event) => onSelect(customQuestions.map((question) => String(question.id)), event.target.checked)}
            />
          </th>
          <th>Custom Question</th>
          <th>Type</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>
        {customQuestions.length === 0 ? (
          <tr>
            <td colSpan="4"><div className="question-state question-state--empty"><p>No custom questions available.</p></div></td>
          </tr>
        ) : (
          customQuestions.map((question) => (
            <tr key={question.id}>
              <td className="question-select-column">
                <input
                  type="checkbox"
                  aria-label={`Select ${question.question}`}
                  checked={selectedIds.includes(String(question.id))}
                  onChange={(event) => onSelect([String(question.id)], event.target.checked)}
                />
              </td>
              <td className="question-text" title={question.question}>{question.question}</td>
              <td>{question.type === 'boolean' ? 'True / False' : 'Multiple Choice'}</td>
              <td className='actions'>
                <ActionButton action="edit" className='btn-secondary action-btn' label="Edit" aria-label="Edit question" onClick={() => onEdit(question)} />
                <ActionButton action="delete" className='btn-danger action-btn' label="Delete" aria-label="Delete question" onClick={() => onDelete(question)} />
              </td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  );
};

export default CustomQuestionsTable;
