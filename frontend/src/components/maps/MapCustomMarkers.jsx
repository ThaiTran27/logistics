import L from 'leaflet';
import { Marker } from 'react-leaflet';
import { toMapPosition } from './mapUtils.js';

const markerSvgs = {
  pickup: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18M5 21V7l8-4 6 3v15M9 21v-6h6v6M9 9h.01M15 9h.01"/></svg>',
  dropoff: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4m0 1h13l-2 4 2 4H5"/></svg>',
  location: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg>'
};

const userLocationMarkup = '<span class="logistics-marker__user-location" aria-hidden="true"></span>';
const vehicleSvg = '<svg aria-hidden="true" viewBox="0 0 32 40" class="logistics-marker__vehicle-icon"><path d="M8 5.5A3.5 3.5 0 0 1 11.5 2h9A3.5 3.5 0 0 1 24 5.5v29a3.5 3.5 0 0 1-3.5 3.5h-9A3.5 3.5 0 0 1 8 34.5z" fill="currentColor"/><path d="M11 7h10v7H11zM11 17h10v11H11z" fill="#fff" opacity=".92"/><path d="M11 31h10v3H11z" fill="#bfdbfe"/><path d="M5 8h3v7H5zm19 0h3v7h-3zM5 26h3v7H5zm19 0h3v7h-3z" fill="#172554"/></svg>';

function markerMarkup(type, heading) {
  if (type === 'user') return userLocationMarkup;
  const className = type === 'driver' ? 'logistics-marker__vehicle' : `logistics-marker__pin logistics-marker__pin--${type}`;
  const content = type === 'driver' ? vehicleSvg : markerSvgs[type] || markerSvgs.location;
  const style = type === 'driver' ? ` style="--driver-heading:${heading}deg"` : '';
  return `<span class="${className}"${style}>${content}</span>`;
}

function makeMarkerIcon(type, heading) {
  const isDriver = type === 'driver';
  const isUser = type === 'user';
  return L.divIcon({
    className: 'logistics-marker',
    html: markerMarkup(type, heading),
    iconSize: isUser ? [18, 18] : isDriver ? [44, 44] : [38, 48],
    iconAnchor: isUser ? [9, 9] : isDriver ? [22, 22] : [19, 44],
    popupAnchor: [0, isDriver ? -20 : -42]
  });
}

export function PickupMarker({ position, title = 'Điểm lấy hàng', onClick }) {
  return <MapCustomMarker position={position} type="pickup" title={title} onClick={onClick} />;
}

export function DropoffMarker({ position, title = 'Điểm giao hàng', onClick }) {
  return <MapCustomMarker position={position} type="dropoff" title={title} onClick={onClick} />;
}

export function DriverMarker({ position, heading = 0, title = 'Vị trí tài xế', onClick }) {
  return <MapCustomMarker position={position} type="driver" heading={heading} title={title} onClick={onClick} />;
}

function MapCustomMarker({ position, type, heading = 0, title, onClick }) {
  const mapPosition = toMapPosition(position);
  if (!mapPosition) return null;

  return (
    <Marker
      position={mapPosition}
      icon={makeMarkerIcon(type, Number.isFinite(Number(heading)) ? Number(heading) : 0)}
      title={title}
      alt={title}
      keyboard
      bubblingMouseEvents={false}
      eventHandlers={onClick ? { click: onClick } : undefined}
    />
  );
}

export default function MapCustomMarkers({ markers = [] }) {
  return markers.map((marker, index) => {
    const type = marker.type || 'location';
    const props = {
      key: marker.id ?? `${type}-${index}`,
      position: marker.position ?? marker,
      heading: marker.heading,
      title: marker.title || (type === 'pickup'
        ? 'Điểm lấy hàng'
        : type === 'dropoff'
          ? 'Điểm giao hàng'
          : type === 'driver'
            ? 'Vị trí tài xế'
            : 'Vị trí trên bản đồ'),
      onClick: marker.onClick
    };

    if (type === 'pickup') return <PickupMarker {...props} />;
    if (type === 'dropoff') return <DropoffMarker {...props} />;
    if (type === 'driver') return <DriverMarker {...props} />;
    if (type === 'user') return <MapCustomMarker {...props} type="user" />;
    return <MapCustomMarker {...props} type="location" />;
  });
}
