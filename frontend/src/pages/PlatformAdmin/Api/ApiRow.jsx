import ActionButton from "../../../components/ui/ActionButton/ActionButton";

const ApiRow = ({ api, healthStatus, onEdit, onDelete }) => (
    <tr>
        <td className="api-table__name">{api.displayName ?? api.name}</td>
        <td>{api.adaptor}</td>
        <td>
            <span className={`status-badge ${api.enabled ? "status-badge--enabled" : "status-badge--disabled"}`}>
                {api.enabled ? "Enabled" : "Disabled"}
            </span>
        </td>
        <td>
            <span className={`health-badge ${healthStatus.className}`}>
                {healthStatus.label}
            </span>
        </td>
        <td>
            <span className={`status-badge ${api.isDefault ? "status-badge--default" : "status-badge--muted"}`}>
                {api.isDefault ? "Default" : "Optional"}
            </span>
        </td>
        <td>
            <ul className="api-endpoints-list">
                {api.endpoints.map(endpoint => (
                    <li key={endpoint.id}>
                        {endpoint.name} <span>({endpoint.method})</span>
                    </li>
                ))}
            </ul>
        </td>
        <td className="api-table--actions">
            <ActionButton
                action="edit"
                label="Edit"
                aria-label={`Edit ${api.name}`}
                type="button"
                className="btn-secondary action-btn"
                onClick={onEdit}
            >
            </ActionButton>
            <ActionButton
                action="delete"
                label="Delete"
                aria-label={`Delete ${api.name}`}
                type="button"
                className="btn-danger action-btn"
                onClick={onDelete}
            >
            </ActionButton>
        </td>
    </tr>
);

export default ApiRow;
