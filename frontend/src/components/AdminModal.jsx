import { useState } from 'react';
import Modal from './Modal';
import { uploadLotImage } from '../services/parkingService';

// Admin Modal for uploading lot images
function UploadLotImage({ lots, onUploadComplete}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const handleUpload = async (e) => {
    e.preventDefault();
    const lotCode = e.target.elements.lot.value;
    const imageFile = e.target.elements.image.files[0];
  
    if (!imageFile) {
      setError('Select an image to upload');
      return;
    }
  
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const data = await uploadLotImage(lotCode, imageFile);
      setResult(data);
      onUploadComplete(data);   // App.jsx reloads the lots so the map updates
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleUpload} className="form-stack">
      <label>
        Parking Lot
        <select name="lot" defaultValue={lots[0]?.code}>
          {lots.map((lot) => (
            <option key={lot.code} value={lot.code}>
              {lot.code} ({lot.permitType})
              </option>
          ))}
            </select>
      </label>

      <label>
        Aerial Image
        <input type="file" name="image" accept="image/*" required />
      </label>

      {busy && <p className="muted">Uploading... Please wait.</p>}
      {error && (
        <p className="muted" role="alert" style={{ color: '#f87171' }}>
          {error}
          </p>
      )}

      {result && (
        <p className="muted" style={{ color: '#4ade80' }}>
          {result.lot}: {result.cars} cars, {result.available} of {result.total_spaces} spots open
          ({result.percent_open}% available)
        </p>
      )}

      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Processing…' : 'Upload & Run'}
        </button>
      </div>
    </form>
  );
}


// Admin Login Modal
// Stays mounted while closed so the entered credentials are kept between opens.
export default function AdminModal({ open, isAuthenticated, onLogin, onLogout, lots = [], onUploadComplete, onClose }) {
  const [adminUser, setAdminUser] = useState('');
  const [adminPass, setAdminPass] = useState('');

  if (!open) return null;

  // Admin Login Handler
  const handleAdminLogin = (e) => {
    e.preventDefault();
    if (adminUser.trim() === 'admin' && adminPass === 'admin') {
      onLogin();
      alert('Admin login successful.');
      onClose();
    } else {
      alert('Demo credentials: username "admin", password "admin"');
    }
  };

  const handleAdminLogout = () => {
    setAdminUser('');
    setAdminPass('');
    onLogout();
    onClose();
  };

  if (isAuthenticated) {
    return (
      <Modal title="Admin Tools" onClose={onClose}>
        <p className="muted" style={{ color: '#4ade80' }}>
          Currently authenticated as <strong>admin</strong>
        </p>

        <UploadLotImage lots={lots} onUploadComplete={onUploadComplete} />

        <div className="form-actions">
          <button type="button" className="btn btn-outline" onClick={handleAdminLogout}>
            Log Out
          </button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title="Admin Login" onClose={onClose}>
      <form onSubmit={handleAdminLogin} className="form-stack">
        <p className="muted">Admin Login Failed</p>
        <p className="muted">Full account features will be implemented later.</p>
        <label>
          Admin User ID
          <input
            value={adminUser}
            onChange={(e) => setAdminUser(e.target.value)}
            placeholder="admin"
            required
          />
        </label>
        <label>
          Admin Password
          <input
            type="password"
            value={adminPass}
            onChange={(e) => setAdminPass(e.target.value)}
            placeholder="password"
            required
          />
        </label>
        <div className="form-actions">
          <button type="submit" className="btn btn-primary">
            Log In
          </button>
        </div>
      </form>
    </Modal>
  );
}
