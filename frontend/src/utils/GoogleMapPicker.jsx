import { useMemo, useRef, useState, useEffect } from 'react';
import { GoogleMapsEmbed } from './googleMaps.jsx';
import { GOVAP_MAP_BOUNDS, GOVAP_WARDS, isWithinGovapServiceArea } from './govapMap.js';

const MAP_ZOOM = 12;
const mapCenter = GOVAP_MAP_BOUNDS.getCenter();

const serviceAreaBoundaryEdges = (() => {
  const edges = new Map();
  GOVAP_WARDS.features.forEach(({ geometry }) => {
    const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
    polygons.forEach((polygon) => {
      const outerRing = polygon[0];
      outerRing.slice(0, -1).forEach((start, index) => {
        const end = outerRing[index + 1];
        const startKey = `${start[0]},${start[1]}`;
        const endKey = `${end[0]},${end[1]}`;
        const key = [startKey, endKey].sort().join('|');
        const edge = edges.get(key);
        if (edge) {
          edge.count += 1;
        } else {
          edges.set(key, { start, end, count: 1 });
        }
      });
    });
  });
  return [...edges.values()].filter(({ count }) => count % 2 === 1);
})();

function projectCoordinate(longitude, latitude, width, height) {
  const scale = 256 * (2 ** MAP_ZOOM);
  const mercatorY = (value) => {
    const radians = (value * Math.PI) / 180;
    return (0.5 - Math.log((1 + Math.sin(radians)) / (1 - Math.sin(radians))) / (4 * Math.PI)) * scale;
  };
  const x = ((longitude + 180) / 360) * scale;
  const y = mercatorY(latitude);
  const centerX = ((mapCenter.lng + 180) / 360) * scale;
  const centerY = mercatorY(mapCenter.lat);
  return [width / 2 + x - centerX, height / 2 + y - centerY];
}

export default function GoogleMapPicker(props) {
  const { value } = props;
  return <GoogleMapPickerForm key={`${value.lat}:${value.lng}`} {...props} />;
}

function GoogleMapPickerForm({ value, onSelect, onOutside }) {
  const mapRef = useRef(null);
  const [latitude, setLatitude] = useState(String(value.lat ?? ''));
  const [longitude, setLongitude] = useState(String(value.lng ?? ''));
  const [mapSize, setMapSize] = useState({ width: 0, height: 0 });
  const parsedLatitude = Number(latitude);
  const parsedLongitude = Number(longitude);
  const coordinatesValid = latitude.trim() !== ''
    && longitude.trim() !== ''
    && Number.isFinite(parsedLatitude)
    && Number.isFinite(parsedLongitude);
  const boundaryPath = useMemo(() => {
    if (!mapSize.width || !mapSize.height) return '';
    return serviceAreaBoundaryEdges.map(({ start, end }) => {
      const [startX, startY] = projectCoordinate(start[0], start[1], mapSize.width, mapSize.height);
      const [endX, endY] = projectCoordinate(end[0], end[1], mapSize.width, mapSize.height);
      return `M${startX.toFixed(1)} ${startY.toFixed(1)}L${endX.toFixed(1)} ${endY.toFixed(1)}`;
    }).join('');
  }, [mapSize]);

  useEffect(() => {
    if (!mapRef.current) return undefined;
    const observer = new ResizeObserver(([entry]) => {
      setMapSize({
        width: entry.contentRect.width,
        height: entry.contentRect.height
      });
    });
    observer.observe(mapRef.current);
    return () => observer.disconnect();
  }, []);

  const selectCoordinates = () => {
    if (!coordinatesValid) {
      window.alert('Vui lòng nhập tọa độ hợp lệ.');
      return;
    }
    if (!isWithinGovapServiceArea(parsedLatitude, parsedLongitude)) {
      onOutside?.();
      return;
    }
    onSelect(parsedLatitude, parsedLongitude);
  };

  const googleMapsUrl = coordinatesValid
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${parsedLatitude},${parsedLongitude}`)}`
    : 'https://www.google.com/maps';

  return (
    <div className="space-y-3">
      <div ref={mapRef} className="relative h-64 overflow-hidden rounded-xl border border-slate-200">
        <GoogleMapsEmbed
          center={`${mapCenter.lat},${mapCenter.lng}`}
          zoom={MAP_ZOOM}
          className="pointer-events-none absolute inset-0 h-full w-full border-0"
          title="Google Maps - khu vực phục vụ Gò Vấp"
        />
        {boundaryPath && (
          <svg
            aria-label="Ranh giới khu vực phục vụ Gò Vấp"
            className="pointer-events-none absolute inset-0 h-full w-full"
            role="img"
            viewBox={`0 0 ${mapSize.width} ${mapSize.height}`}
            preserveAspectRatio="none"
          >
            <path d={boundaryPath} fill="none" stroke="#dc2626" strokeWidth="3" vectorEffect="non-scaling-stroke" />
            {isWithinGovapServiceArea(value.lat, value.lng) && (() => {
              const [markerX, markerY] = projectCoordinate(Number(value.lng), Number(value.lat), mapSize.width, mapSize.height);
              return <circle cx={markerX} cy={markerY} r="7" fill="#2563eb" stroke="#fff" strokeWidth="3" vectorEffect="non-scaling-stroke" />;
            })()}
          </svg>
        )}
      </div>
      <p className="text-xs font-semibold text-red-700">Viền đỏ: khu vực nhận đơn tại Gò Vấp.</p>
      <p className="text-xs text-slate-600">
        Google Maps không cần API key. Lấy tọa độ trên Google Maps, nhập bên dưới rồi xác nhận vị trí.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-bold text-slate-600">
          Vĩ độ (latitude)
          <input
            type="number"
            step="any"
            value={latitude}
            onChange={(event) => setLatitude(event.target.value)}
            placeholder="10.837"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
          />
        </label>
        <label className="text-xs font-bold text-slate-600">
          Kinh độ (longitude)
          <input
            type="number"
            step="any"
            value={longitude}
            onChange={(event) => setLongitude(event.target.value)}
            placeholder="106.669"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
          />
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={selectCoordinates}
          className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white hover:bg-blue-800"
        >
          Xác nhận tọa độ
        </button>
        <a
          href={googleMapsUrl}
          target="_blank"
          rel="noreferrer"
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50"
        >
          Mở Google Maps
        </a>
      </div>
    </div>
  );
}
