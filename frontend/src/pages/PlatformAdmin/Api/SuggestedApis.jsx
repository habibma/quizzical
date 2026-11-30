import ActionButton from "../../../components/ui/ActionButton/ActionButton";

const getButtonLabel = (api) => {
    if (api.adaptor === "opentdb") return "Add OpenTDB API";
    if (api.adaptor === "trivia-api") return "Add Trivia API";
    return `Add ${api.name}`;
};

const SuggestedApis = ({ apis, onAddApi }) => (
    <section className="api-actions" aria-labelledby="suggested-apis-title">
        <div className="api-actions__content">
            <h2 id="suggested-apis-title">Suggested APIs</h2>
            <p>Add a preconfigured quiz provider to get started.</p>
        </div>
        <div className="api-actions__buttons">
            {apis.map(api => (
                <ActionButton
                    key={api.adaptor}
                    action="add"
                    className="btn-primary"
                    size="lg"
                    label={getButtonLabel(api)}
                    onClick={() => onAddApi(api)}
                />
            ))}
        </div>
    </section>
);

export default SuggestedApis;
