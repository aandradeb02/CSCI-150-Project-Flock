import { INITIAL_LOTS, INITIAL_ADMIN_LOGS } from '../mocks/mockData';

const USE_MOCK = import.meta.env.VITE_USE_MOCK !== 'false';
export const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';
// Where lot occupancy comes from: 'mock' (local sample data) or 'live' (the Django API)
export const DATA_SOURCE = USE_MOCK ? 'mock' : 'live';
const TIMEOUT_LIMIT_MS = 15000;

/**
 * Normalizes backend database lot records into the UI schema required by the React components.
 * Merges telemetry from the database (e.g., P20 occupancy) into the base campus lot definitions.
 */
export function normalizeLotData(backendData, baseLots = INITIAL_LOTS) {
  const backendLots = Array.isArray(backendData) ? backendData : (backendData?.lots || []);
  if (!backendLots.length) return baseLots;

  const backendMap = new Map();
  backendLots.forEach((bLot) => {
    const rawName = String(bLot.lot_name || bLot.name || bLot.code || '').toUpperCase().trim();
    if (rawName) {
      backendMap.set(rawName, bLot);
    }
  });

  return baseLots.map((baseLot) => {
    const baseCode = String(baseLot.code || '').toUpperCase();
    const baseName = String(baseLot.name || '').toUpperCase();
    const bLot = backendMap.get(baseCode) || backendMap.get(baseName);
    if (!bLot) return baseLot;

    const percentFull = typeof bLot.occupancy_percentage === 'number'
      ? Math.round(bLot.occupancy_percentage)
      : (typeof bLot.percentFull === 'number' ? bLot.percentFull : baseLot.percentFull);

    let lastUpdated = baseLot.lastUpdated;
    if (bLot.recorded_at) {
      try {
        const d = new Date(bLot.recorded_at);
        if (!isNaN(d.getTime())) {
          lastUpdated = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
        }
      } catch {
        // keep fallback
      }
    }

    return {
      ...baseLot,
      percentFull,
      lastUpdated,
      totalSpaces: bLot.total_spaces ?? baseLot.totalSpaces,
      availableSpaces: bLot.available_spaces ?? baseLot.availableSpaces,
      occupiedSpaces: bLot.occupied_spaces ?? baseLot.occupiedSpaces,
      status: 'OK'
    };
  });
}

/**
 * Fetches Fresno State parking lot occupancy.
 * Automatically uses local mock data when VITE_USE_MOCK=true, or calls GET /api/lots when false.
 */
export function fetchParkingLots({ simulatedDelayMs = 250, customLots = null, permitFilter = 'All', onSystemLog }) {
  const startTime = performance.now();

  const requestPromise = USE_MOCK
    ? new Promise((resolve) => {
        setTimeout(() => {
          const elapsed = Math.round(performance.now() - startTime);
          if (elapsed > 3000 && onSystemLog) {
            onSystemLog(`[WARN] Display time (${elapsed}ms) exceeded the 3000ms target.`);
          } else if (onSystemLog) {
            onSystemLog(`[OK] Occupancy rendered in ${elapsed}ms (< 3000ms target).`);
          }
          resolve(customLots || INITIAL_LOTS);
        }, simulatedDelayMs);
      })
    : fetch(
        `${API_BASE}/lots${permitFilter !== 'All' ? `?permitType=${encodeURIComponent(permitFilter)}` : ''}`
      ).then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}: Failed to fetch lots`);
        const data = await res.json();
        const elapsed = Math.round(performance.now() - startTime);
        if (elapsed > 3000 && onSystemLog) {
          onSystemLog(`[WARN] API display time (${elapsed}ms) exceeded the 3000ms target.`);
        } else if (onSystemLog) {
          onSystemLog(`[OK] API occupancy rendered in ${elapsed}ms.`);
        }
        return normalizeLotData(data, customLots || INITIAL_LOTS);
      });

  const timeoutPromise = new Promise((_, reject) => {
    setTimeout(() => {
      reject(new Error('Request took longer than 15 seconds. Please refresh the application.'));
    }, TIMEOUT_LIMIT_MS);
  });

  return Promise.race([requestPromise, timeoutPromise]);
}

/**
 * Fetches hourly or daily forecast for a specific lot: GET /api/lots/:lotId/forecast?interval=hourly|daily
 */
export async function fetchLotForecast(lotId, interval = 'hourly') {
  if (USE_MOCK) {
    const lot = INITIAL_LOTS.find((l) => l.id === lotId);
    return {
      lotId,
      interval,
      hasForecastData: lot ? lot.hasForecastData : false,
      predictions: lot && lot.hasForecastData ? lot.forecasts[interval] : []
    };
  }
  const res = await fetch(`${API_BASE}/lots/${encodeURIComponent(lotId)}/forecast?interval=${encodeURIComponent(interval)}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}: Failed to fetch forecast`);
  return res.json();
}

/**
 * Admin authentication: POST /api/admin/login
 */
export async function loginAdmin(username, password) {
  if (USE_MOCK) {
    if (username === 'admin' && password === 'admin') {
      return { authenticated: true, adminUser: username, logs: INITIAL_ADMIN_LOGS };
    }
    throw new Error('Invalid admin credentials');
  }
  const res = await fetch(`${API_BASE}/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  });
  if (!res.ok) throw new Error('Invalid admin credentials');
  return res.json();
}

/**
 * Updates drone acquisition parameters: PUT /api/admin/drone-settings
 */
export async function updateDroneSettings(settings, token = null) {
  if (USE_MOCK) {
    return { status: 'OK', settings };
  }
  const res = await fetch(`${API_BASE}/admin/drone-settings`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify(settings)
  });
  if (!res.ok) throw new Error('Failed to update drone settings');
  return res.json();
}

export async function uploadLotImage(lotCode, imageFile){
  const formData = new FormData();
  formData.append('lot', lotCode);
  formData.append('image', imageFile);

  const res = await fetch(`${API_BASE}/lots/upload/`, { method: 'POST', body: formData });
  
  let data = {};
  try {
    data = await res.json();
  } catch {
    // reply wasn't JSON, leave data empty
  }

  if (!res.ok) {
    throw new Error(data.error || 'Failed to upload lot image');
  }
  return data;
}