import React from 'react';
import ActionButton from '../../../components/ui/ActionButton/ActionButton';

const ClassItem = ({ classItem, onEdit, onDelete }) => {
  if (!classItem) return null;

  return (
    <article className="class-card">
      <div className="class-card__header">
        <div>
          <p className="class-card__eyebrow">Class</p>
          <h3 className="class-card__title">{classItem.name}</h3>
        </div>

        <span className="class-card__status class-card__status--active">
          {classItem.teacherName || 'Unassigned'}
        </span>
      </div>

      <p className="class-card__description">{classItem.description}</p>

      <div className="class-card__meta">
        <div>
          <span className="class-card__label">Teacher</span>
          <strong>{classItem.teacherName || 'Unassigned'}</strong>
        </div>
        <div>
          <span className="class-card__label">Students</span>
          <strong>{classItem.studentsCount}</strong>
        </div>
      </div>

      <div className="class-card__actions">
        <ActionButton
          action="edit"
          label="Edit"
          type="button"
          className="btn-action"
          onClick={() => onEdit && onEdit(classItem)}
        />
        <ActionButton
          action="delete"
          label="Delete"
          type="button"
          className="btn-action"
          onClick={() => onDelete && onDelete(classItem.id)}
        />
      </div>
    </article>
  );
};

export default ClassItem;
