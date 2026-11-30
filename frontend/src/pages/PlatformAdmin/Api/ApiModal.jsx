import { useEffect, useState } from "react";

import Modal from "../../../components/ui/Modal";
import Input from "../../../components/ui/Input";
import Button from "../../../components/ui/Button/Button";
import EndpointRow from "./EndpointRow";
import { testApiSourceConnection } from "../../../services/backendService.js";
import { apiSources } from "./sources.js";

import "./Api.css";

const createInitialApiData = (source = apiSources[0]) => ({
    id: null,
    name: source.name,
    displayName: source.displayName,
    description: source.description ?? "",
    provider: source.provider,
    baseUrl: source.baseUrl,
    enabled: true,
    availableToTeachers: true,
    isDefault: false,
    version: source.version ?? "",
    authentication: "none",
    authDetails: {},
    endpoints: source.endpoints.map((endpoint) => ({ ...endpoint })),
});

const normalizeApiData = (api) => {
    const source = apiSources.find((item) => item.name === api?.name) ?? apiSources[0];
    return {
        ...createInitialApiData(source),
        ...api,
        name: source.name,
        displayName: api.displayName ?? source.displayName,
        provider: source.provider,
        baseUrl: source.baseUrl,
        authentication: "none",
        endpoints: source.endpoints.map((endpoint) => ({ ...endpoint })),
    };
};

const ApiModal = ({
    isOpen,
    onClose,
    apiSource,
    isEditing,
    onSubmit,
    customClass,
}) => {
    const [apiData, setApiData] = useState(() => createInitialApiData());
    const [connectionResults, setConnectionResults] = useState({});
    const [submitError, setSubmitError] = useState("");
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        if (isOpen) {
            setApiData(isEditing && apiSource ? normalizeApiData(apiSource) : createInitialApiData());
            setConnectionResults({});
            setSubmitError("");
            setSubmitting(false);
        }
    }, [isOpen, isEditing, apiSource]);

    const handleInputChange = (event) => {
        const { name, value, type, checked } = event.target;
        if (name === "name") {
            const source = apiSources.find((item) => item.name === value);
            if (!source) return;
            setApiData((previous) => ({
                ...createInitialApiData(source),
                enabled: previous.enabled,
                availableToTeachers: previous.availableToTeachers,
                isDefault: previous.isDefault,
            }));
            setConnectionResults({});
            return;
        }

        setApiData((previous) => ({
            ...previous,
            [name]: type === "checkbox" ? checked : value,
        }));
    };

    const handleConnect = async (endpoint) => {
        setConnectionResults((previous) => ({
            ...previous,
            [endpoint.id]: { loading: true, connected: false, error: null },
        }));

        try {
            await testApiSourceConnection({
                name: apiData.name,
                baseUrl: apiData.baseUrl,
                endpoint,
            });
            setConnectionResults((previous) => ({
                ...previous,
                [endpoint.id]: { loading: false, connected: true, error: null },
            }));
        } catch (error) {
            setConnectionResults((previous) => ({
                ...previous,
                [endpoint.id]: {
                    loading: false,
                    connected: false,
                    error: error.message || "Unable to connect to this endpoint.",
                },
            }));
        }
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        setSubmitError("");
        setSubmitting(true);
        try {
            await onSubmit(apiData);
        } catch (error) {
            setSubmitError(error.message || "Unable to save API source.");
        } finally {
            setSubmitting(false);
        }
    };

    if (!isOpen) return null;

    return (
        <Modal isOpen={isOpen} onClose={onClose} customClass={customClass}>
            <header className="api-modal--header">
                <h2>{isEditing ? "Edit" : "Add"} API</h2>
            </header>

            <form className="api-modal--form" onSubmit={handleSubmit}>
                <fieldset className="form-fieldset api-form-general">
                    <legend>API source</legend>
                    <Input
                        as="select"
                        label="Provider"
                        id="name"
                        name="name"
                        value={apiData.name}
                        onChange={handleInputChange}
                        disabled={isEditing}
                        options={apiSources.map((source) => ({
                            value: source.name,
                            label: source.displayName,
                        }))}
                    />
                    <Input
                        label="Display name"
                        id="displayName"
                        name="displayName"
                        value={apiData.displayName}
                        onChange={handleInputChange}
                        required
                    />
                    <Input
                        label="Description"
                        id="description"
                        name="description"
                        value={apiData.description}
                        onChange={handleInputChange}
                    />
                    <Input
                        label="Base URL"
                        id="baseUrl"
                        name="baseUrl"
                        value={apiData.baseUrl}
                        disabled
                    />
                    <p>Provider URLs and supported endpoints are managed by Quizzical.</p>
                </fieldset>

                <fieldset className="form-fieldset api-form-checkboxes">
                    <legend>Settings</legend>
                    <Input
                        type="checkbox"
                        label="Enabled"
                        id="enabled"
                        name="enabled"
                        checked={apiData.enabled}
                        onChange={handleInputChange}
                    />
                    <Input
                        type="checkbox"
                        label="Available to teachers"
                        id="availableToTeachers"
                        name="availableToTeachers"
                        checked={apiData.availableToTeachers}
                        onChange={handleInputChange}
                    />
                    <Input
                        type="checkbox"
                        label="Default"
                        id="isDefault"
                        name="isDefault"
                        checked={apiData.isDefault}
                        onChange={handleInputChange}
                    />
                </fieldset>

                <fieldset className="form-fieldset api-form-endpoints">
                    <legend>Supported endpoints</legend>
                    {apiData.endpoints.map((endpoint, index) => (
                        <EndpointRow
                            key={endpoint.id}
                            index={index}
                            endpoint={endpoint}
                            readOnly
                            onConnect={handleConnect}
                            connectionResult={connectionResults[endpoint.id]}
                        />
                    ))}
                </fieldset>

                {submitError && <p className="error" role="alert">{submitError}</p>}
                <div className="api-form-actions">
                    <Button
                        type="submit"
                        className="btn-primary"
                        text={submitting ? "Saving..." : isEditing ? "Update API" : "Add API"}
                        disabled={submitting}
                    />
                    <Button
                        type="button"
                        className="btn-secondary"
                        text="Cancel"
                        onClick={onClose}
                        disabled={submitting}
                    />
                </div>
            </form>
        </Modal>
    );
};

export default ApiModal;
