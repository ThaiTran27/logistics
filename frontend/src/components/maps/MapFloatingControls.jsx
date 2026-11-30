import { useState } from 'react';
import { Layers, LocateFixed } from 'lucide-react';
import { toMapPosition } from './mapUtils.js';

export default function MapFloatingControls({
  map,
  isSatellite,
  onToggleSatellite,
  centerPosition
}) {
  const [gpsError, setGpsError] = useState('');

  const centerMap = (position) => {
    if (!map) return false;
    const coordinates = toMapPosition(position);
    if (!coordinates) return false;
    map.flyTo({
      center: [coordinates[1], coordinates[0]],
      zoom: Math.max(map.getZoom(), 15),
      duration: 600,
      essential: true
    });
    setGpsError('');
    return true;
  };

  const centerOnGps = () => {
    if (centerMap(centerPosition)) return;
    if (!navigator.geolocation) {
      setGpsError('Thiết bị không hỗ trợ định vị GPS.');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      ({ coords }) => centerMap([coords.latitude, coords.longitude]),
      (error) => setGpsError(error.message || 'Không thể lấy vị trí GPS.'),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 }
    );
  };

  return (
    <div className="logistics-map-controls">
      <div className="logistics-map-controls__group" role="group" aria-label="Điều khiển bản đồ">
        <button
          type="button"
          className="logistics-map-control"
          onClick={(event) => {
            event.stopPropagation();
            onToggleSatellite();
          }}
          aria-label={isSatellite ? 'Chuyển sang bản đồ thường' : 'Chuyển sang ảnh vệ tinh'}
          title={isSatellite ? 'Bản đồ thường' : 'Ảnh vệ tinh'}
        >
          <Layers size={19} aria-hidden="true" />
          <span>{isSatellite ? 'Bản đồ' : 'Vệ tinh'}</span>
        </button>
        <button
          type="button"
          className="logistics-map-control"
          onClick={(event) => {
            event.stopPropagation();
            centerOnGps();
          }}
          aria-label="Đưa bản đồ về vị trí GPS"
          title="Về vị trí GPS"
        >
          <LocateFixed size={19} aria-hidden="true" />
          <span>GPS</span>
        </button>
      </div>
      {gpsError && <p className="logistics-map-controls__error" role="status">{gpsError}</p>}
    </div>
  );
}
