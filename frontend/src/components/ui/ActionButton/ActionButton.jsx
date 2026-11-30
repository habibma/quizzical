import AddIcon from '../../../assets/icons/AddIcon';
import CopyIcon from '../../../assets/icons/CopyIcon';
import DeleteIcon from '../../../assets/icons/DeleteIcon';
import EditIcon from '../../../assets/icons/EditIcon';
import VisibleIcon from '../../../assets/icons/VisibleIcon';
import { useSettings } from '../../../context/Admin/SettingsContext';
import Button from '../Button/Button';

const ACTION_ICONS = {
    add: AddIcon,
    create: AddIcon,
    view: VisibleIcon,
    edit: EditIcon,
    duplicate: CopyIcon,
    delete: DeleteIcon,
    remove: DeleteIcon,
};

const ActionButton = ({
    action,
    label,
    className = '',
    title,
    'aria-label': ariaLabel,
    ...buttonProps
}) => {
    const { actionButtonStyle } = useSettings();
    const Icon = ACTION_ICONS[action];
    const iconOnly = actionButtonStyle === 'icon' && Boolean(Icon);
    const actionClass = action === 'edit'
        ? 'action-button--edit'
        : action === 'delete' || action === 'remove'
            ? 'action-button--delete'
            : '';

    return (
        <Button
            {...buttonProps}
            className={`action-button ${actionClass} ${iconOnly ? 'action-button--icon' : ''} ${className}`.trim()}
            text={iconOnly ? <span aria-hidden="true"><Icon /></span> : label}
            title={iconOnly ? title || ariaLabel || label : title}
            aria-label={iconOnly ? ariaLabel || label : ariaLabel}
        />
    );
};

export default ActionButton;
