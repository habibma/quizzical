import { useState, useMemo } from "react";
import { useApi } from "../../../context/Admin/ApiContext.jsx";

import ConfirmDialog from "../../../components/ui/ConfirmDialog/ConfirmDialog";
import ApiModal from "./ApiModal";
import ApiHeader from "./ApiHeader";
import ApiSummary from "./ApiSummary";
import ApiToolbar from "./ApiToolbar";
import ApiTable from "./ApiTable";
import SuggestedApis from "./SuggestedApis";
import { apiSources } from "./sources.js";

import './Api.css'

const Api = () => {

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [selectedApiSource, setSelectedApiSource] = useState(null);
  const [apiToDelete, setApiToDelete] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const { apis, loading, error, addApi, updateApi, removeApi } = useApi();

  const getHealthStatus = (api) => {
    if (!api.enabled) {
      return { label: 'Offline', className: 'health-badge--offline' };
    }

    if (!api.endpoints || api.endpoints.length === 0) {
      return { label: 'Warning', className: 'health-badge--warning' };
    }

    return { label: 'Healthy', className: 'health-badge--healthy' };
  };

  const filteredApis = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();

    return apis.filter((api) => {
      const searchableText = [api.displayName, api.name, api.adaptor, api.baseUrl, api.provider]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      const matchesSearch = !query || searchableText.includes(query);

      if (!matchesSearch) {
        return false;
      }

      if (statusFilter === 'all') {
        return true;
      }

      const healthStatus = getHealthStatus(api).label.toLowerCase();

      if (statusFilter === 'enabled') {
        return api.enabled;
      }

      if (statusFilter === 'disabled') {
        return !api.enabled;
      }

      return healthStatus === statusFilter;
    });
  }, [apis, searchTerm, statusFilter]);

  const handleAddApi = () => {
    setSelectedApiSource(null);
    setIsEditing(false);
    setIsModalOpen(true);
  }

  const handleEditApi = (api) => {
    setSelectedApiSource(api);
    setIsEditing(true);
    setIsModalOpen(true);
  }

  const handleDeleteApi = (api) => {
    setApiToDelete(api);
  };

  const handleConfirmDelete = async () => {
    if (apiToDelete) {
      try {
        await removeApi(apiToDelete.id);
        setApiToDelete(null);
      } catch {
        // The API context exposes the request error to this page.
      }
    }
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setSelectedApiSource(null);
    setIsEditing(false);
  }

  const handleSaveApi = async (api) => {
    if (isEditing) {
      await updateApi(api.id, api);
    } else {
      await addApi(api);
    }
    handleCloseModal();
  };

  const handleAddSuggestedApi = async (api) => {
    try {
      await addApi(api);
    } catch {
      // The API context exposes the request error to this page.
    }
  };

  const stats = {
    total: apis.length,
    enabled: apis.filter(api => api.enabled).length,
    healthy: apis.filter(api => getHealthStatus(api).label === 'Healthy').length,
    offline: apis.filter(api => getHealthStatus(api).label === 'Offline').length,
  };

  return (
    <div className="api-container">
      <ApiHeader onAddApi={handleAddApi} />
      <ApiSummary {...stats} />
      <ApiToolbar
        searchTerm={searchTerm}
        onSearchChange={setSearchTerm}
        statusFilter={statusFilter}
        onStatusChange={setStatusFilter}
      />
      <ApiTable
        apis={filteredApis}
        getHealthStatus={getHealthStatus}
        onEdit={handleEditApi}
        onDelete={handleDeleteApi}
      />

      {error && <p className="error" role="alert">{error}</p>}
      {loading && apis.length === 0 && <p role="status">Loading API sources...</p>}

      <ApiModal
        isOpen={isModalOpen}
        onClose={handleCloseModal}
        apiSource={selectedApiSource}
        isEditing={isEditing}
        onSubmit={handleSaveApi}
        customClass="api-modal"
      />

      <ConfirmDialog
        isOpen={Boolean(apiToDelete)}
        title="Delete API?"
        message={`Are you sure you want to delete ${apiToDelete?.displayName ?? apiToDelete?.name}? This action cannot be undone.`}
        confirmText="Delete API"
        cancelText="Keep API"
        onConfirm={handleConfirmDelete}
        onClose={() => setApiToDelete(null)}
      />

      <SuggestedApis apis={apiSources} existingApis={apis} loading={loading} onAddApi={handleAddSuggestedApi} />

      <footer className="api-footer">
        <p>Quizical &copy; 2024 | in progress...</p>
      </footer>
    </div>
  );
};

export default Api