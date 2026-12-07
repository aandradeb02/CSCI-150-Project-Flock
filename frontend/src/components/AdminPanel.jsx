import { useEffect, useRef, useState } from 'react';
import { ShieldCheck, Upload, X, RefreshCw, Download, Trash2 } from 'lucide-react';

const TABS = [
  { id: 'images', label: 'Image Uploads' },
  { id: 'lots', label: 'Lot Availability' },
  { id: 'system', label: 'System' }
];

const ACCEPTED_IMAGE_TYPES = ['image/png', 'image/jpeg'];
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

// Returns an error message if the file can't be sent to the image processor, otherwise null.
function validateLotImage(file) {
  if (!ACCEPTED_IMAGE_TYPES.includes(file?.type)) {
    return `${file?.name ?? 'File'}: only PNG or JPEG images can be processed.`;
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return `${file.name}: image is larger than 20 MB.`;
  }
  return null;
}

const formatSize = (bytes) =>
  bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`;

// jsdom (tests) has no createObjectURL
const makePreviewUrl = (file) =>
  typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : null;
const freePreviewUrl = (url) => {
  if (url) URL.revokeObjectURL(url);
};

const describeResult = (r) =>
  `${r.lot}: ${r.cars} cars, ${r.available} of ${r.total_spaces} spots open (${r.percent_open}% available)`;

// Upload one aerial image for a lot. The backend runs the image processor on it
// and saves the count, and the map refreshes with the new numbers.
function ImageUploadTab({ lots, onUploadImage }) {
  const [lotCode, setLotCode] = useState(lots[0]?.code ?? '');
  const [selected, setSelected] = useState(null); // { file, previewUrl }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const [uploads, setUploads] = useState([]);
  const fileInputRef = useRef(null);

  // Lots arrive after the first render; pick the first one once they do
  useEffect(() => {
    if (!lotCode && lots[0]) setLotCode(lots[0].code);
  }, [lots, lotCode]);

  // Free the preview URL when it is replaced or the panel unmounts
  const previewUrl = selected?.previewUrl;
  useEffect(() => () => freePreviewUrl(previewUrl), [previewUrl]);

  const clearSelection = () => {
    setSelected(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const chooseFile = (file) => {
    setResult(null);
    if (!file) {
      setSelected(null);
      return;
    }
    const problem = validateLotImage(file);
    if (problem) {
      setError(problem);
      clearSelection();
      return;
    }
    setError(null);
    setSelected({ file, previewUrl: makePreviewUrl(file) });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selected || !lotCode) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const data = await onUploadImage(lotCode, selected.file);
      setResult(data);
      setUploads((prev) => [{ id: `${Date.now()}-${prev.length}`, text: describeResult(data) }, ...prev]);
      clearSelection();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="admin-control-group" onSubmit={handleSubmit}>
      <label>
        Parking lot
        <select className="admin-input" value={lotCode} onChange={(e) => setLotCode(e.target.value)}>
          {lots.map((lot) => (
            <option key={lot.code} value={lot.code}>{lot.code} — {lot.name}</option>
          ))}
        </select>
      </label>
      <label>
        Aerial image (PNG or JPEG, up to 20 MB)
        <input
          ref={fileInputRef}
          className="admin-input"
          type="file"
          accept={ACCEPTED_IMAGE_TYPES.join(',')}
          onChange={(e) => chooseFile(e.target.files?.[0])}
        />
      </label>

      {selected && (
        <div className="admin-upload-preview">
          {selected.previewUrl ? (
            <img className="admin-upload-thumb" src={selected.previewUrl} alt="Selected image preview" />
          ) : (
            <div className="admin-upload-thumb" aria-hidden="true" />
          )}
          <div className="admin-upload-info">
            <strong>{selected.file.name}</strong>
            <span className="muted">{formatSize(selected.file.size)}</span>
          </div>
          <button
            type="button"
            className="chip admin-upload-remove"
            onClick={clearSelection}
            disabled={busy}
            aria-label="Remove image"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {busy && <p className="muted">Uploading and running the image processor... Please wait.</p>}
      {error && <p className="admin-error" role="alert">{error}</p>}
      {result && <p className="login-success" role="status">{describeResult(result)}</p>}

      <div className="btn-group">
        <button type="submit" className="btn btn-primary btn-sm" disabled={!selected || busy}>
          <Upload size={14} /> {busy ? 'Processing…' : 'Upload & Run Processor'}
        </button>
      </div>

      {uploads.length > 0 && (
        <div className="admin-logs">
          <strong>Uploads this session:</strong>
          {uploads.map((u) => (
            <div key={u.id} className="sys-log-line">{u.text}</div>
          ))}
        </div>
      )}
    </form>
  );
}

// Mark lots unavailable (closed) or available again.
function LotAvailabilityTab({ lots, onSetAvailability }) {
  return (
    <div className="admin-control-group">
      <ul className="admin-lot-list">
        {lots.map((lot) => (
          <li key={lot.id} className="admin-lot-row">
            <div>
              <strong>{lot.code}</strong> <span className="muted">{lot.name}</span>
              <div className={lot.unavailable ? 'admin-status-off' : 'admin-status-on'}>
                {lot.unavailable ? 'Unavailable' : 'Available'}
              </div>
            </div>
            <button
              type="button"
              className={`chip ${lot.unavailable ? 'active' : ''}`}
              onClick={() => onSetAvailability(lot.id, Boolean(lot.unavailable))}
              aria-label={`${lot.unavailable ? 'Mark available' : 'Mark unavailable'}: ${lot.code}`}
            >
              {lot.unavailable ? 'Mark Available' : 'Mark Unavailable'}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

const formatTime = (date) => date.toLocaleTimeString();

// e.g. flock-system-log-2026-12-06-1627.txt
const logFileName = (date = new Date()) => {
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`;
  return `flock-system-log-${stamp}.txt`;
};

// Saves the log as a text file, oldest line first (the panel shows newest first).
function downloadLog(systemLogs) {
  const blob = new Blob([[...systemLogs].reverse().join('\n') + '\n'], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = logFileName();
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

// Where the lot data comes from, when it last loaded, and the last thing that went wrong.
function ConnectionStatus({ connection, onRefreshLots }) {
  const live = connection.source === 'live';
  return (
    <section className="admin-control-group" aria-label="Connection status">
      <strong>Connection Status</strong>
      <dl className="admin-status-card">
        <dt>Data source</dt>
        <dd className={live ? 'admin-status-live' : 'admin-status-mock'}>
          {live ? `Live API (${connection.apiBase})` : 'Mock data'}
        </dd>

        <dt>Last lot load</dt>
        <dd>
          {connection.lastLoadedAt
            ? `${formatTime(connection.lastLoadedAt)} (${connection.lastLoadMs} ms)`
            : 'Not loaded yet'}
        </dd>

        <dt>Last error</dt>
        <dd className={connection.lastError ? 'admin-status-off' : undefined}>
          {connection.lastError
            ? `${connection.lastError} (${formatTime(connection.lastErrorAt)})`
            : 'None'}
        </dd>
      </dl>
      <div className="btn-group">
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={onRefreshLots}
          disabled={connection.loading}
        >
          <RefreshCw size={14} /> {connection.loading ? 'Loading...' : 'Refresh lots now'}
        </button>
      </div>
    </section>
  );
}

// Connection status plus the system log (API load times, timeouts, uploads, admin actions).
function SystemTab({ connection, systemLogs, onRefreshLots, onClearLogs }) {
  const empty = systemLogs.length === 0;
  return (
    <>
      <ConnectionStatus connection={connection} onRefreshLots={onRefreshLots} />

      <section className="admin-control-group" aria-label="System log">
        <div className="admin-logs">
          <strong>System Log:</strong>
          {empty && <div className="sys-log-line muted">No entries.</div>}
          {systemLogs.map((log, index) => (
            <div key={index} className="sys-log-line">{log}</div>
          ))}
        </div>
        <div className="btn-group">
          <button type="button" className="btn btn-outline btn-sm" onClick={onClearLogs} disabled={empty}>
            <Trash2 size={14} /> Clear log
          </button>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => downloadLog(systemLogs)} disabled={empty}>
            <Download size={14} /> Download log
          </button>
        </div>
      </section>
    </>
  );
}

// Full-screen Admin Panel: opens after a successful admin login; reopen it from the Admin modal.
export default function AdminPanel({
  lots,
  systemLogs,
  connection,
  onRefreshLots,
  onClearLogs,
  onSetAvailability,
  onUploadImage,
  onClose
}) {
  const [tab, setTab] = useState('images');

  return (
    <aside className="admin-panel" aria-label="Admin panel">
      <div className="admin-panel-header">
        <span><ShieldCheck size={18} /> Admin Panel</span>
        <button
          type="button"
          className="admin-close-btn"
          onClick={onClose}
          title="Hide Admin Panel"
          aria-label="Hide Admin Panel"
        >
          ×
        </button>
      </div>

      <div className="admin-panel-tabs btn-group" role="tablist">
        {TABS.map((t) => (
          <button
            type="button"
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            className={`chip ${tab === t.id ? 'active' : ''}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="admin-panel-body">
        {/* Tabs stay mounted so a chosen image survives switching tabs */}
        <div role="tabpanel" hidden={tab !== 'images'}>
          <ImageUploadTab lots={lots} onUploadImage={onUploadImage} />
        </div>
        <div role="tabpanel" hidden={tab !== 'lots'}>
          <LotAvailabilityTab lots={lots} onSetAvailability={onSetAvailability} />
        </div>
        <div role="tabpanel" hidden={tab !== 'system'} className="admin-panel-stack">
          <SystemTab
            connection={connection}
            systemLogs={systemLogs}
            onRefreshLots={onRefreshLots}
            onClearLogs={onClearLogs}
          />
        </div>
      </div>
    </aside>
  );
}
