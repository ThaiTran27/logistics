import { useEffect, useState } from 'react';
import { API_URL, apiFetch } from '../../utils/apiFetch.js';
import { parseCoordinate } from './mapUtils.js';

// Làm tròn tọa độ (~11 m) để GPS rung nhẹ không gọi lại API chỉ đường liên tục.
const roundCoordinate = (value) => Number(value).toFixed(4);

/**
 * Lấy lộ trình chạy theo đường thật (OSRM qua /api/map/route) cho danh sách điểm theo thứ tự.
 * points: mảng "lat,lng" | [lat, lng] | { lat, lng }; điểm đầu là xuất phát, điểm cuối là đích.
 * Trả về { directions: { geometry, distance_m, duration_s, steps } | null, error, loading }.
 */
export default function useRoadDirections(points, { enabled = true } = {}) {
  const positions = (points || []).map(parseCoordinate).filter(Boolean)
    .filter((position, index, list) => index === 0
      || position[0] !== list[index - 1][0] || position[1] !== list[index - 1][1]);
  const requestKey = enabled && positions.length >= 2
    ? positions.map(([lat, lng]) => `${roundCoordinate(lat)},${roundCoordinate(lng)}`).join('|')
    : '';
  const [state, setState] = useState({ key: '', directions: null, error: '' });

  useEffect(() => {
    if (!requestKey) return undefined;
    const keyPoints = requestKey.split('|');
    const from = keyPoints[0];
    const to = keyPoints[keyPoints.length - 1];
    const via = keyPoints.slice(1, -1).join('|');
    const params = new URLSearchParams({ from, to });
    if (via) params.set('via', via);

    const controller = new AbortController();
    apiFetch(`${API_URL}/api/map/route?${params.toString()}`, { signal: controller.signal })
      .then(async (response) => {
        const result = await response.json().catch(() => ({}));
        if (!response.ok || !result.success) throw new Error(result.message || 'Không lấy được chỉ đường.');
        setState({ key: requestKey, directions: result.data, error: '' });
      })
      .catch((error) => {
        if (error.name === 'AbortError') return;
        setState({
          key: requestKey,
          directions: null,
          error: error.message || 'Không kết nối được dịch vụ chỉ đường.'
        });
      });
    return () => controller.abort();
  }, [requestKey]);

  const isCurrent = Boolean(requestKey) && state.key === requestKey;
  const sameDestination = Boolean(requestKey) && state.key.split('|').pop() === requestKey.split('|').pop();
  return {
    // Giữ lộ trình cũ trong lúc tải lại (khi GPS di chuyển) để đường vẽ không bị nhấp nháy.
    directions: isCurrent || sameDestination ? state.directions : null,
    error: isCurrent ? state.error : '',
    loading: Boolean(requestKey) && !isCurrent
  };
}

export function formatRouteDistance(meters) {
  const value = Number(meters || 0);
  return value >= 1000 ? `${(value / 1000).toFixed(1)} km` : `${Math.round(value)} m`;
}
