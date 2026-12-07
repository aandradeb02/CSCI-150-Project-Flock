import { useState } from 'react';
import Modal from './Modal';

// Admin Login Modal: a successful login opens the admin panel behind this card,
// and the card shows the success message until it is dismissed.
// Stays mounted while closed so the entered credentials are kept between opens.
export default function AdminModal({ open, isAuthenticated, onLogin, onLogout, onOpenPanel, onClose }) {
  const [adminUser, setAdminUser] = useState('');
  const [adminPass, setAdminPass] = useState('');
  // 'success' right after logging in, 'failed' after wrong credentials, otherwise null
  const [loginResult, setLoginResult] = useState(null);

  if (!open) return null;

  const close = () => {
    setLoginResult(null);
    onClose();
  };

  // Admin Login Handler
  const handleAdminLogin = (e) => {
    e.preventDefault();
    if (adminUser.trim() === 'admin' && adminPass === 'admin') {
      setAdminPass('');
      setLoginResult('success');
      onLogin();
    } else {
      setLoginResult('failed');
    }
  };

  const handleAdminLogout = () => {
    setAdminUser('');
    setAdminPass('');
    onLogout();
    close();
  };

  if (loginResult === 'success') {
    return (
      <Modal title="Admin Login" onClose={close}>
        <div className="form-stack">
          <p className="login-success" role="status">
            Admin login successful. Welcome, <strong>{adminUser.trim()}</strong>.
          </p>
          <div className="form-actions">
            <button type="button" className="btn btn-primary" onClick={close}>
              Continue to Admin Panel
            </button>
          </div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title="Admin Login" onClose={close}>
      <form onSubmit={handleAdminLogin} className="form-stack">
        <p className="muted">Full account features will be implemented later.</p>
        {loginResult === 'failed' && (
          <p className="login-error" role="alert">
            Admin login failed. Demo credentials: username "admin", password "admin".
          </p>
        )}
        {isAuthenticated && (
          <p className="muted" style={{ color: '#4ade80' }}>
            Currently authenticated as <strong>admin</strong>
          </p>
        )}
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
          {isAuthenticated && (
            <>
              <button
                type="button"
                className="btn btn-outline"
                onClick={handleAdminLogout}
              >
                Log Out
              </button>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => {
                  onOpenPanel();
                  close();
                }}
              >
                Open Admin Panel
              </button>
            </>
          )}
          <button type="submit" className="btn btn-primary">
            Log In
          </button>
        </div>
      </form>
    </Modal>
  );
}
