import ActionButton from '../../../components/ui/ActionButton/ActionButton';

const TeacherItem = ({ teacher, onView, onEdit, onRemove }) => {
    const initials = teacher.name?.charAt(0).toUpperCase() || '?';
    const statusClass = (teacher.status || 'active').toLowerCase().replace(/\s+/g, '-');
    const assignedClasses = (teacher.classes_assigned || [])
        .map((assignedClass) => typeof assignedClass === 'string' ? assignedClass : assignedClass.name)
        .filter(Boolean);

    return (
        <div className="teacher-item">
            <div className="teacher-item__identity">
                {teacher.profilePic ? (
                    <img
                        src={teacher.profilePic}
                        alt={`${teacher.name}'s profile`}
                        className="teacher-item--profile-pic"
                    />
                ) : (
                    <div className="teacher-item--profile-placeholder">
                        {initials}
                    </div>
                )}

                <div className="teacher-item--info">
                    <h3 className="teacher-item--name">{teacher.name}</h3>
                    <p className="teacher-item--email">{teacher.email}</p>
                </div>
            </div>

            <div>
                <p className="teacher-item--classes">
                    {assignedClasses.join(', ') || 'No classes assigned'}
                </p>
            </div>

            <div>
                <span className={`status-badge status-badge--${statusClass}`}>
                    {teacher.status || 'active'}
                </span>
            </div>

            <div className="teacher-item__actions">
                <ActionButton
                    action="view"
                    className="teacher-item__view"
                    onClick={() => onView && onView(teacher)}
                    label="View"
                    aria-label={`View ${teacher.name}`}
                />
                <ActionButton
                    action="edit"
                    className="teacher-item__edit"
                    onClick={() => onEdit && onEdit(teacher)}
                    label="Edit"
                    aria-label={`Edit ${teacher.name}`}
                />
                <ActionButton
                    action="remove"
                    className="teacher-item__remove"
                    onClick={() => onRemove && onRemove(teacher)}
                    label="Remove"
                    aria-label={`Remove ${teacher.name}`}
                />
            </div>
        </div>
    );
};

export default TeacherItem;