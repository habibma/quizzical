import Button from "../../../components/ui/Button/Button";

const getButtonLabel = (api) => `Add ${api.displayName}`;

const SuggestedApis = ({ apis, existingApis = [], loading = false, onAddApi }) => {
    const existingSourceNames = new Set(existingApis.map((api) => api.name));
    const suggestions = apis.filter((api) => !existingSourceNames.has(api.name));

    return (
        <section className="api-actions" aria-labelledby="suggested-apis-title">
            <div className="api-actions__content">
                <h2 id="suggested-apis-title">Suggested APIs</h2>
                <p>Add a preconfigured quiz provider to get started.</p>
            </div>
            <div className="api-actions__buttons">
                {suggestions.map(api => (
                    <Button
                        key={api.name}
                        className="btn-primary"
                        size="lg"
                        text={getButtonLabel(api)}
                        onClick={() => onAddApi(api)}
                        disabled={loading}
                    />
                ))}
                {!suggestions.length && !loading && <p>All supported API sources are configured.</p>}
            </div>
        </section>
    );
};

export default SuggestedApis;
