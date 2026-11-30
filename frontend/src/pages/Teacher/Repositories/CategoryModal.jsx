import Modal from '../../../components/ui/Modal';
import Button from '../../../components/ui/Button/Button';

const CategoryModal = ({ isOpen, onClose, list, repoId, onToggleCategory, loading, error, onRetry }) => {

  if (!isOpen) return null;

  return (
    <Modal customClass="repos-category-modal" isOpen={isOpen} onClose={onClose} title="Categories">
      {loading ? (
        <p className="repository-modal-state">Loading categories...</p>
      ) : error ? (
        <div className="repository-modal-state repository-modal-state--error">
          <p>{error}</p>
          <Button className="btn-secondary" onClick={onRetry} text="Retry" />
        </div>
      ) : list.length > 0 ? (
        <table className="category-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {list.map(item => (
              <tr key={item.id}>
                <td>{item.displayName}</td>
                <td>
                  <span className={item.available && item.enabled ? "status-enabled" : "status-disabled"}>
                    {!item.available ? "Not in source" : item.enabled ? "Available" : "Unavailable"}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (<p>No categories available.</p>)}
    </Modal>
  )
}

export default CategoryModal;
