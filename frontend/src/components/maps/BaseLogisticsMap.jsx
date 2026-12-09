import { useEffect, useMemo, useRef, useState } from 'react';
import { AttributionControl, Map, setWorkerUrl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { GOVAP_MAP_CENTER } from '../../utils/govapMap.js';
import MapCustomMarkers from './MapCustomMarkers.jsx';
import MapFloatingControls from './MapFloatingControls.jsx';
import { toMapPosition } from './mapUtils.js';
import './maps.css';

const STREET_STYLE = {
  version: 8,
  sources: {
    'esri-streets': {
      type: 'raster',
      tiles: [
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}'
      ],
      tileSize: 256,
      attribution: 'Tiles &copy; Esri'
    }
  },
  layers: [{
    id: 'esri-streets-layer',
    type: 'raster',
    source: 'esri-streets',
    minzoom: 0,
    maxzoom: 19
  }]
};
const SATELLITE_STYLE = {
  version: 8,
  sources: {
    satellite: {
      type: 'raster',
      tiles: [
        import.meta.env.VITE_MAP_SATELLITE_TILE_URL
          || 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
      ],
      tileSize: 256,
      attribution: import.meta.env.VITE_MAP_SATELLITE_ATTRIBUTION
        || 'Tiles &copy; Esri, Maxar, Earthstar Geographics, and the GIS User Community'
    }
  },
  layers: [{ id: 'satellite-imagery', type: 'raster', source: 'satellite' }]
};
// MapLibre 6 tự đoán worker ở "./maplibre-gl-worker.mjs" cạnh bundle, nhưng Vite không xuất file đó
// (trên Vercel đường dẫn này trả về index.html). Thiếu worker thì nguồn GeoJSON — đường chỉ dẫn —
// không bao giờ được vẽ. Chỉ định rõ URL worker do Vite xuất ra.
setWorkerUrl(maplibreWorkerUrl);

const ROUTE_SOURCE_ID = 'logistics-route';
const ROUTE_LAYER_ID = 'logistics-route-line';
const ROUTE_CASING_LAYER_ID = 'logistics-route-casing';
const NEXT_SOURCE_ID = 'logistics-route-next';
const NEXT_LAYER_ID = 'logistics-route-next-line';
const NEXT_CASING_LAYER_ID = 'logistics-route-next-casing';

function geometryToPositions(geometry) {
  const coordinates = Array.isArray(geometry) ? geometry : geometry?.coordinates;
  if (!Array.isArray(coordinates)) return null;
  const positions = coordinates
    .map((coordinate) => toMapPosition([coordinate?.[1], coordinate?.[0]]))
    .filter(Boolean);
  return positions.length > 1 ? positions : null;
}

function getRouteBounds(routePositions) {
  const coordinates = routePositions.map(([latitude, longitude]) => [longitude, latitude]);
  return coordinates.reduce((bounds, [longitude, latitude]) => ({
    minLongitude: Math.min(bounds.minLongitude, longitude),
    minLatitude: Math.min(bounds.minLatitude, latitude),
    maxLongitude: Math.max(bounds.maxLongitude, longitude),
    maxLatitude: Math.max(bounds.maxLatitude, latitude)
  }), {
    minLongitude: Infinity,
    minLatitude: Infinity,
    maxLongitude: -Infinity,
    maxLatitude: -Infinity
  });
}

function getRouteFeature(routePositions) {
  return {
    type: 'Feature',
    properties: {},
    geometry: {
      type: 'LineString',
      coordinates: routePositions.map(([latitude, longitude]) => [longitude, latitude])
    }
  };
}

export default function BaseLogisticsMap({
  center = GOVAP_MAP_CENTER,
  zoom = 13,
  className = 'h-full w-full',
  markers = [],
  route = [],
  routeGeometry = null,
  secondaryRouteGeometry = null,
  routePulse = false,
  fitRoute = true,
  centerOnPosition,
  onMapClick,
  onCenterChange,
  onMapMovingChange,
  flyToPosition,
  children,
  title = 'Bản đồ Logistics',
  showControls = true,
  scrollWheelZoom = true,
  updateViewport = true
}) {
  const mapContainerRef = useRef(null);
  const callbacksRef = useRef({});
  const initialOptionsRef = useRef({
    center: toMapPosition(center) || GOVAP_MAP_CENTER,
    zoom,
    scrollWheelZoom
  });
  // Người dùng đã tự kéo/phóng to bản đồ thì không tự căn lại tuyến nữa, cho đến khi đổi điểm đến.
  const userMovedRef = useRef(false);
  const lastTargetKeyRef = useRef('');
  const [mapInstance, setMapInstance] = useState(null);
  const [isSatellite, setIsSatellite] = useState(false);
  const mapCenter = toMapPosition(center) || GOVAP_MAP_CENTER;
  const routePositions = useMemo(
    () => route.map(toMapPosition).filter(Boolean),
    [route]
  );
  // Đường đi thực tế theo mạng lưới đường (GeoJSON [lng, lat]) nếu có; nếu không thì nối thẳng các điểm.
  const roadPositions = useMemo(() => geometryToPositions(routeGeometry), [routeGeometry]);
  // Các chặng sau (điểm ưu tiên 2, 3… rồi về kho) vẽ nhạt, nằm dưới đường chính.
  const nextPositions = useMemo(() => geometryToPositions(secondaryRouteGeometry), [secondaryRouteGeometry]);
  const linePositions = roadPositions || routePositions;
  const centerKey = mapCenter.join(',');
  const routeKey = routePositions.map(([latitude, longitude]) => `${latitude},${longitude}`).join('|');
  const lineKey = `${routeKey}#${roadPositions ? roadPositions.length : 0}`;
  const gpsTarget = centerOnPosition
    || markers.find((marker) => marker.type === 'driver')?.position
    || null;

  useEffect(() => {
    callbacksRef.current = { onMapClick, onCenterChange, onMapMovingChange };
  }, [onCenterChange, onMapClick, onMapMovingChange]);

  useEffect(() => {
    if (!mapContainerRef.current) return undefined;
    const [latitude, longitude] = initialOptionsRef.current.center;
    const map = new Map({
      container: mapContainerRef.current,
      style: STREET_STYLE,
      center: [longitude, latitude],
      zoom: initialOptionsRef.current.zoom,
      attributionControl: false,
      scrollZoom: initialOptionsRef.current.scrollWheelZoom,
      dragRotate: true,
      touchZoomRotate: true,
      cooperativeGestures: false,
      pitchWithRotate: false,
      maxPitch: 0
    });
    map.addControl(new AttributionControl({ compact: true }), 'bottom-right');

    const onLoad = () => {
      map.resize();
      setMapInstance(map);
    };
    const onClick = (event) => callbacksRef.current.onMapClick?.(event.lngLat);
    const onMoveStart = (event) => {
      // Chỉ thao tác của người dùng (kéo, cuộn, chụm) mới có originalEvent; lệnh tự căn bản đồ thì không.
      if (event?.originalEvent) userMovedRef.current = true;
      callbacksRef.current.onMapMovingChange?.(true);
    };
    const onMoveEnd = () => {
      callbacksRef.current.onMapMovingChange?.(false);
      callbacksRef.current.onCenterChange?.(map.getCenter());
    };
    const onWindowResize = () => map.resize();
    map.on('load', onLoad);
    map.on('click', onClick);
    map.on('movestart', onMoveStart);
    map.on('moveend', onMoveEnd);

    const resizeObserver = new ResizeObserver(() => map.resize());
    resizeObserver.observe(mapContainerRef.current);
    window.addEventListener('resize', onWindowResize);

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener('resize', onWindowResize);
      map.off('load', onLoad);
      map.off('click', onClick);
      map.off('movestart', onMoveStart);
      map.off('moveend', onMoveEnd);
      map.remove();
    };
  }, []);

  useEffect(() => {
    if (!mapInstance || !updateViewport) return;
    const targetKey = routePositions.length ? routePositions[routePositions.length - 1].join(',') : centerKey;
    if (lastTargetKeyRef.current !== targetKey) {
      lastTargetKeyRef.current = targetKey;
      userMovedRef.current = false;
    }
    if (userMovedRef.current) return;
    if (fitRoute && linePositions.length > 1) {
      const bounds = getRouteBounds(linePositions);
      mapInstance.fitBounds([
        [bounds.minLongitude, bounds.minLatitude],
        [bounds.maxLongitude, bounds.maxLatitude]
      ], { padding: 44, maxZoom: zoom, duration: 0 });
    } else if (routePositions.length === 1) {
      const [latitude, longitude] = routePositions[0];
      mapInstance.jumpTo({ center: [longitude, latitude], zoom });
    } else {
      const position = toMapPosition(centerKey.split(','));
      if (position) mapInstance.jumpTo({ center: [position[1], position[0]], zoom });
    }
  }, [centerKey, fitRoute, mapInstance, lineKey, linePositions, routePositions, updateViewport, zoom]);

  useEffect(() => {
    if (!mapInstance || !flyToPosition) return;
    const target = toMapPosition(flyToPosition);
    if (target) {
      mapInstance.flyTo({
        center: [target[1], target[0]],
        zoom,
        duration: 700,
        essential: true
      });
    }
  }, [flyToPosition, mapInstance, zoom]);

  useEffect(() => {
    if (!mapInstance) return undefined;
    // Lưu ý: không chặn bằng map.isStyleLoaded() — hàm này trả về false khi tile nền còn đang tải,
    // khiến đường chỉ dẫn không bao giờ được vẽ. Chỉ cần style đã parse xong là thêm layer được;
    // nếu chưa, thử lại ở sự kiện styledata/idle kế tiếp.
    const updateRouteLayer = () => {
      try {
        if (linePositions.length < 2) {
          if (mapInstance.getLayer(ROUTE_LAYER_ID)) mapInstance.removeLayer(ROUTE_LAYER_ID);
          if (mapInstance.getLayer(ROUTE_CASING_LAYER_ID)) mapInstance.removeLayer(ROUTE_CASING_LAYER_ID);
          if (mapInstance.getSource(ROUTE_SOURCE_ID)) mapInstance.removeSource(ROUTE_SOURCE_ID);
          return true;
        }

        const feature = getRouteFeature(linePositions);
        const source = mapInstance.getSource(ROUTE_SOURCE_ID);
        if (source) {
          source.setData(feature);
        } else {
          mapInstance.addSource(ROUTE_SOURCE_ID, { type: 'geojson', data: feature });
        }
        // Viền trắng bên dưới + đường xanh đậm phía trên, giống app gọi xe.
        if (!mapInstance.getLayer(ROUTE_CASING_LAYER_ID)) {
          mapInstance.addLayer({
            id: ROUTE_CASING_LAYER_ID,
            type: 'line',
            source: ROUTE_SOURCE_ID,
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
              'line-color': '#ffffff',
              'line-width': ['interpolate', ['linear'], ['zoom'], 11, 7, 16, 12],
              'line-opacity': 0.95
            }
          });
        }
        if (!mapInstance.getLayer(ROUTE_LAYER_ID)) {
          mapInstance.addLayer({
            id: ROUTE_LAYER_ID,
            type: 'line',
            source: ROUTE_SOURCE_ID,
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
              'line-color': '#1a73e8',
              'line-width': ['interpolate', ['linear'], ['zoom'], 11, 4, 16, 8],
              'line-opacity': 1
            }
          });
        }
        // Đường thẳng tạm (chưa có đường thật) hiện nhạt hơn; không dùng line-dasharray.
        mapInstance.setPaintProperty(ROUTE_LAYER_ID, 'line-opacity', roadPositions ? 1 : 0.55);
        return true;
      } catch {
        return false; // Style chưa sẵn sàng (vd. đang đổi nền vệ tinh) — thử lại ở sự kiện sau.
      }
    };
    const retryIfMissing = () => {
      if (linePositions.length >= 2 && !mapInstance.getLayer(ROUTE_LAYER_ID)) updateRouteLayer();
    };

    mapInstance.on('style.load', updateRouteLayer);
    mapInstance.on('styledata', retryIfMissing);
    mapInstance.on('idle', retryIfMissing);
    updateRouteLayer();
    return () => {
      mapInstance.off('style.load', updateRouteLayer);
      mapInstance.off('styledata', retryIfMissing);
      mapInstance.off('idle', retryIfMissing);
    };
  }, [mapInstance, lineKey, linePositions, roadPositions]);

  useEffect(() => {
    if (!mapInstance) return undefined;
    const updateNextLayer = () => {
      try {
        if (!nextPositions) {
          if (mapInstance.getLayer(NEXT_LAYER_ID)) mapInstance.removeLayer(NEXT_LAYER_ID);
          if (mapInstance.getLayer(NEXT_CASING_LAYER_ID)) mapInstance.removeLayer(NEXT_CASING_LAYER_ID);
          if (mapInstance.getSource(NEXT_SOURCE_ID)) mapInstance.removeSource(NEXT_SOURCE_ID);
          return;
        }
        const feature = getRouteFeature(nextPositions);
        const source = mapInstance.getSource(NEXT_SOURCE_ID);
        if (source) source.setData(feature);
        else mapInstance.addSource(NEXT_SOURCE_ID, { type: 'geojson', data: feature });
        // Chèn dưới đường chính (nếu đã có) để đường đến điểm ưu tiên 1 luôn nổi trên cùng.
        const beforeId = mapInstance.getLayer(ROUTE_CASING_LAYER_ID) ? ROUTE_CASING_LAYER_ID : undefined;
        if (!mapInstance.getLayer(NEXT_CASING_LAYER_ID)) {
          mapInstance.addLayer({
            id: NEXT_CASING_LAYER_ID,
            type: 'line',
            source: NEXT_SOURCE_ID,
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: { 'line-color': '#ffffff', 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 5, 16, 9], 'line-opacity': 0.9 }
          }, beforeId);
        }
        if (!mapInstance.getLayer(NEXT_LAYER_ID)) {
          mapInstance.addLayer({
            id: NEXT_LAYER_ID,
            type: 'line',
            source: NEXT_SOURCE_ID,
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: { 'line-color': '#7fb2f0', 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 3, 16, 6], 'line-opacity': 0.95 }
          }, beforeId);
        }
      } catch {
        // Style chưa sẵn sàng — thử lại ở sự kiện sau.
      }
    };
    const retryIfMissing = () => {
      if (nextPositions && !mapInstance.getLayer(NEXT_LAYER_ID)) updateNextLayer();
    };
    mapInstance.on('style.load', updateNextLayer);
    mapInstance.on('styledata', retryIfMissing);
    mapInstance.on('idle', retryIfMissing);
    updateNextLayer();
    return () => {
      mapInstance.off('style.load', updateNextLayer);
      mapInstance.off('styledata', retryIfMissing);
      mapInstance.off('idle', retryIfMissing);
    };
  }, [mapInstance, nextPositions]);

  // Đường tới điểm cần đến trước nhấp nháy (độ đậm dao động liên tục).
  useEffect(() => {
    if (!mapInstance || !routePulse) return undefined;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) return undefined;
    let frameId = 0;
    let lastFrame = 0;
    const animate = (time) => {
      frameId = window.requestAnimationFrame(animate);
      if (time - lastFrame < 60) return;
      lastFrame = time;
      try {
        if (mapInstance.getLayer(ROUTE_LAYER_ID)) {
          const opacity = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(time / 180));
          mapInstance.setPaintProperty(ROUTE_LAYER_ID, 'line-opacity', opacity);
        }
      } catch {
        // Bỏ qua khung hình khi style đang đổi.
      }
    };
    frameId = window.requestAnimationFrame(animate);
    return () => {
      window.cancelAnimationFrame(frameId);
      try {
        if (mapInstance.getLayer(ROUTE_LAYER_ID)) mapInstance.setPaintProperty(ROUTE_LAYER_ID, 'line-opacity', 1);
      } catch {
        // Bản đồ có thể đã bị huỷ.
      }
    };
  }, [mapInstance, routePulse]);

  const toggleSatellite = () => {
    const nextIsSatellite = !isSatellite;
    setIsSatellite(nextIsSatellite);
    mapInstance?.setStyle(nextIsSatellite ? SATELLITE_STYLE : STREET_STYLE);
  };

  return (
    <div className={`logistics-map ${isSatellite ? 'logistics-map--satellite' : ''} ${className}`} aria-label={title}>
      <div ref={mapContainerRef} className="logistics-map__canvas" />
      <MapCustomMarkers map={mapInstance} markers={markers} />
      {showControls && mapInstance && (
        <MapFloatingControls
          map={mapInstance}
          isSatellite={isSatellite}
          onToggleSatellite={toggleSatellite}
          centerPosition={gpsTarget}
        />
      )}
      {children}
    </div>
  );
}
