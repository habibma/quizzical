import ActionButton from "../../../components/ui/ActionButton/ActionButton";
import AdminPageHeader from "../../../components/ui/AdminPageHeader/AdminPageHeader";

const ApiHeader = ({ onAddApi }) => (
    <AdminPageHeader
        eyebrow="Platform Admin"
        title="APIs"
        description="Manage and monitor your connected quiz providers."
        actions={<ActionButton action="add" className="btn-primary" label="Add API" onClick={onAddApi} />}
        classNames={{
            root: "api-header",
            content: "api-header--content",
            eyebrow: "api-header--eyebrow",
            description: "lead",
            actions: "api-header__actions",
        }}
    />
);

export default ApiHeader;
