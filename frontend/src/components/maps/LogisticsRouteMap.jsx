import { GOVAP_MAP_CENTER } from '../../utils/govapMap.js';
import BaseLogisticsMap from './BaseLogisticsMap.jsx';
import { parseCoordinate, toMapPosition } from './mapUtils.js';

export default function LogisticsRouteMap({
  origin,
  destination,
  waypoints = [],
  point,
  markers = [],
  originType = 'pickup',
  zoom = 14,
  nationwide = false,
  className = 'h-full w-full',
  title = 'Bản đồ Logistics',
  center,
  routeGeometry = null,
  destinationType = 'dropoff',
  destinationTitle = 'Điểm đến',
  destinationLabel,
  destinationPulse = false,
  originVehicle,
  secondaryRouteGeometry = null,
  routePulse = false
}) {
  const originPosition = parseCoordinate(origin);
  const destinationPosition = parseCoordinate(destination);
  const waypointPositions = waypoints.map(parseCoordinate).filter(Boolean);
  const pointPosition = parseCoordinate(point);
  const route = [originPosition, ...waypointPositions, destinationPosition].filter(Boolean);
  const mapMarkers = [
    ...(pointPosition
      ? [{ id: 'map-point', position: pointPosition, type: 'driver', title: title || 'Vị trí hiện tại' }]
      : []),
    ...(originPosition
      ? [{ id: 'route-origin', position: originPosition, type: originType, vehicle: originVehicle, title: originType === 'driver' ? 'Vị trí tài xế' : 'Điểm bắt đầu' }]
      : []),
    ...waypointPositions.map((position, index) => ({
      id: `route-waypoint-${index}`,
      position,
      type: 'location',
      title: `Điểm trung chuyển ${index + 1}`
    })),
    ...(destinationPosition
      ? [{ id: 'route-destination', position: destinationPosition, type: destinationType, title: destinationTitle, label: destinationLabel, pulse: destinationPulse }]
      : []),
    ...markers
  ];
  const mapCenter = nationwide
    ? [16, 107]
    : toMapPosition(center) || route[0] || pointPosition || GOVAP_MAP_CENTER;

  return (
    <BaseLogisticsMap
      center={mapCenter}
      zoom={nationwide ? 6 : zoom}
      className={className}
      markers={mapMarkers}
      route={route}
      routeGeometry={routeGeometry}
      secondaryRouteGeometry={secondaryRouteGeometry}
      routePulse={routePulse}
      fitRoute={!nationwide}
      title={title}
    />
  );
}
