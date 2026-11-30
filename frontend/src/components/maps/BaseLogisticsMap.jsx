import { useEffect, useMemo, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapContainer, Polyline, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import { GOVAP_MAP_CENTER, MAP_ATTRIBUTION, MAP_TILE_URL } from '../../utils/govapMap.js';
import MapCustomMarkers from './MapCustomMarkers.jsx';
import MapFloatingControls from './MapFloatingControls.jsx';
import { toMapPosition } from './mapUtils.js';
import './maps.css';

const SATELLITE_TILE_URL = import.meta.env.VITE_MAP_SATELLITE_TILE_URL
  || 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const SATELLITE_ATTRIBUTION = import.meta.env.VITE_MAP_SATELLITE_ATTRIBUTION
  || 'Tiles &copy; <a href="https://www.esri.com/" target="_blank" rel="noreferrer">Esri</a> — Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community';

function MapViewportUpdater({ center, zoom, routePositions, fitRoute }) {
  const map = useMap();
  const routeKey = routePositions.map(([lat, lng]) => `${lat},${lng}`).join('|');
  const centerKey = center.join(',');

  useEffect(() => {
    const positions = routeKey
      ? routeKey.split('|').map((position) => position.split(',').map(Number))
      : [];
    if (fitRoute && positions.length > 1) {
      map.fitBounds(L.latLngBounds(positions), { padding: [44, 44], maxZoom: zoom });
    } else if (positions.length === 1) {
      map.setView(positions[0], zoom);
    } else {
      const position = toMapPosition(centerKey.split(','));
      if (position) map.setView(position, zoom);
    }
  }, [centerKey, fitRoute, map, routeKey, zoom]);

  return null;
}

function MapFlyToPosition({ position, zoom }) {
  const map = useMap();

  useEffect(() => {
    const target = toMapPosition(position);
    if (target) map.flyTo(target, zoom);
  }, [map, position, zoom]);

  return null;
}

function MapClickHandler({ onMapClick }) {
  useMapEvents({
    click(event) {
      onMapClick?.(event.latlng);
    }
  });
  return null;
}

function MapSizeInvalidator() {
  const map = useMap();

  useEffect(() => {
    const invalidateSize = () => map.invalidateSize({ pan: false });
    const timeoutId = window.setTimeout(invalidateSize, 0);
    const observer = new ResizeObserver(invalidateSize);
    observer.observe(map.getContainer());
    window.addEventListener('resize', invalidateSize);

    return () => {
      window.clearTimeout(timeoutId);
      observer.disconnect();
      window.removeEventListener('resize', invalidateSize);
    };
  }, [map]);

  return null;
}

function MapCenterChangeHandler({ onCenterChange, onMapMovingChange }) {
  const map = useMap();

  useMapEvents({
    movestart() {
      onMapMovingChange?.(true);
    },
    moveend() {
      onMapMovingChange?.(false);
      onCenterChange?.(map.getCenter());
    }
  });

  return null;
}

export default function BaseLogisticsMap({
  center = GOVAP_MAP_CENTER,
  zoom = 13,
  className = 'h-full w-full',
  markers = [],
  route = [],
  fitRoute = true,
  centerOnPosition,
  onMapClick,
  onCenterChange,
  onMapMovingChange,
  flyToPosition,
  children,
  title = 'Bản đồ Logistics',
  tileUrl = MAP_TILE_URL,
  satelliteTileUrl = SATELLITE_TILE_URL,
  showControls = true,
  scrollWheelZoom = true,
  updateViewport = true
}) {
  const [isSatellite, setIsSatellite] = useState(false);
  const mapCenter = toMapPosition(center) || GOVAP_MAP_CENTER;
  const routePositions = useMemo(
    () => route.map(toMapPosition).filter(Boolean),
    [route]
  );
  const gpsTarget = centerOnPosition
    || markers.find((marker) => marker.type === 'driver')?.position
    || null;

  return (
    <MapContainer
      center={mapCenter}
      zoom={zoom}
      className={`logistics-map ${isSatellite ? 'logistics-map--satellite' : ''} ${className}`}
      aria-label={title}
      zoomControl={false}
      attributionControl
      scrollWheelZoom={scrollWheelZoom}
      keyboard
    >
      <TileLayer
        key={isSatellite ? 'satellite' : 'silver'}
        url={isSatellite ? satelliteTileUrl : tileUrl}
        attribution={isSatellite ? SATELLITE_ATTRIBUTION : MAP_ATTRIBUTION}
        maxZoom={19}
      />
      {updateViewport && (
        <MapViewportUpdater
          center={mapCenter}
          zoom={zoom}
          routePositions={routePositions}
          fitRoute={fitRoute}
        />
      )}
      {flyToPosition && <MapFlyToPosition position={flyToPosition} zoom={zoom} />}
      <MapSizeInvalidator />
      {(onCenterChange || onMapMovingChange) && (
        <MapCenterChangeHandler
          onCenterChange={onCenterChange}
          onMapMovingChange={onMapMovingChange}
        />
      )}
      <MapCustomMarkers markers={markers} />
      {routePositions.length > 1 && (
        <Polyline
          positions={routePositions}
          pathOptions={{ color: '#2563eb', weight: 5, opacity: 0.82, lineCap: 'round', lineJoin: 'round' }}
        />
      )}
      {showControls && (
        <MapFloatingControls
          isSatellite={isSatellite}
          onToggleSatellite={() => setIsSatellite((current) => !current)}
          centerPosition={gpsTarget}
        />
      )}
      {onMapClick && <MapClickHandler onMapClick={onMapClick} />}
      {children}
    </MapContainer>
  );
}
