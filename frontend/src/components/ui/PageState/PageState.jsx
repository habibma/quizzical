import Button from '../Button/Button';
import ActionButton from '../ActionButton/ActionButton';
import './PageState.css';

const PageState = ({
  title,
  message,
  variant = 'empty',
  className,
  headingLevel: Heading = 'h3',
  actionLabel,
  action,
  onAction,
  role,
}) => (
  <div
    className={[
      'page-state',
      `page-state--${variant}`,
      className,
      className && variant !== 'empty' ? `${className}--${variant}` : '',
    ].filter(Boolean).join(' ')}
    role={role ?? (variant === 'error' ? 'alert' : undefined)}
  >
    {title && <Heading>{title}</Heading>}
    {message && <p>{message}</p>}
    {onAction && (action
      ? <ActionButton action={action} onClick={onAction} label={actionLabel || 'Retry'} />
      : <Button onClick={onAction} text={actionLabel || 'Retry'} />)}
  </div>
);

export default PageState;
