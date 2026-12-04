import { useEffect } from 'react';
import { Marker } from 'maplibre-gl';
import { toMapPosition } from './mapUtils.js';

const markerSvgs = {
  warehouse: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21V9l9-5 9 5v12"/><path d="M7 21v-8h10v8M7 17h10"/></svg>',
  pickup: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18M5 21V7l8-4 6 3v15M9 21v-6h6v6M9 9h.01M15 9h.01"/></svg>',
  dropoff: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4m0 1h13l-2 4 2 4H5"/></svg>',
  location: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg>'
};

const userLocationMarkup = '<span class="logistics-marker__user-location" aria-hidden="true"></span>';
const vehicleSvg = '<svg aria-hidden="true" viewBox="0 0 32 40" class="logistics-marker__vehicle-icon"><path d="M8 5.5A3.5 3.5 0 0 1 11.5 2h9A3.5 3.5 0 0 1 24 5.5v29a3.5 3.5 0 0 1-3.5 3.5h-9A3.5 3.5 0 0 1 8 34.5z" fill="currentColor"/><path d="M11 7h10v7H11zM11 17h10v11H11z" fill="#fff" opacity=".92"/><path d="M11 31h10v3H11z" fill="#bfdbfe"/><path d="M5 8h3v7H5zm19 0h3v7h-3zM5 26h3v7H5zm19 0h3v7h-3z" fill="#172554"/></svg>';

// Icon phương tiện nhìn ngang (không xoay theo hướng) cho tài xế theo loại xe của đơn.
const vehicleTypeSvgs = {
  motorbike: '<svg aria-hidden="true" viewBox="0 0 32 24" class="logistics-marker__vehicle-side"><circle cx="7" cy="17" r="4.5" fill="none" stroke="currentColor" stroke-width="2.4"/><circle cx="25" cy="17" r="4.5" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M7 17l5-8h6l3 8M18 9l2-4h4M12 9h-3" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M13 13h7l2 4h-9z" fill="currentColor"/></svg>',
  van: '<svg aria-hidden="true" viewBox="0 0 32 24" class="logistics-marker__vehicle-side"><path d="M2 6a2 2 0 0 1 2-2h15l7 5 4 2v6a1 1 0 0 1-1 1H2z" fill="currentColor"/><path d="M19 6h-4v5h10z" fill="#fff" opacity=".9"/><circle cx="8" cy="19" r="3.2" fill="#172554" stroke="#fff" stroke-width="1.6"/><circle cx="24" cy="19" r="3.2" fill="#172554" stroke="#fff" stroke-width="1.6"/></svg>',
  truck: '<svg aria-hidden="true" viewBox="0 0 32 24" class="logistics-marker__vehicle-side"><path d="M1 3h19v15H1z" fill="currentColor"/><path d="M20 8h6l5 5v5H20z" fill="currentColor"/><path d="M22 10h3.5l3 3H22z" fill="#fff" opacity=".9"/><circle cx="7" cy="19.5" r="3.2" fill="#172554" stroke="#fff" stroke-width="1.6"/><circle cx="25" cy="19.5" r="3.2" fill="#172554" stroke="#fff" stroke-width="1.6"/></svg>'
};

function createMarkerElement(type, heading, title, { vehicle, label, pulse } = {}) {
  const element = document.createElement('div');
  element.className = `logistics-marker logistics-marker--${type}${pulse ? ' logistics-marker--pulse' : ''}`;
  element.setAttribute('role', 'img');
  element.setAttribute('aria-label', title);
  element.title = title;

  if (type === 'user') {
    element.innerHTML = userLocationMarkup;
  } else {
    const icon = document.createElement('span');
    const vehicleIcon = type === 'driver' ? vehicleTypeSvgs[vehicle] : null;
    icon.className = type === 'driver'
      ? `logistics-marker__vehicle${vehicleIcon ? ` logistics-marker__vehicle--${vehicle}` : ''}`
      : `logistics-marker__pin logistics-marker__pin--${type}`;
    if (type === 'driver') {
      if (vehicleIcon) {
        icon.innerHTML = vehicleIcon;
      } else {
        icon.style.setProperty('--driver-heading', `${heading}deg`);
        icon.innerHTML = vehicleSvg;
      }
    } else if (label !== undefined && label !== null && label !== '') {
      const text = document.createElement('span');
      text.className = 'logistics-marker__pin-label';
      text.textContent = String(label);
      icon.append(text);
    } else {
      icon.innerHTML = markerSvgs[type] || markerSvgs.location;
    }
    element.append(icon);
  }
  return element;
}

function getMarkerTitle(marker, type) {
  return marker.title || (type === 'pickup'
    ? 'Điểm lấy hàng'
    : type === 'dropoff'
      ? 'Điểm giao hàng'
      : type === 'driver'
        ? 'Vị trí tài xế'
        : type === 'user'
          ? 'Vị trí GPS'
          : 'Vị trí trên bản đồ');
}

export default function MapCustomMarkers({ map, markers = [] }) {
  useEffect(() => {
    if (!map) return undefined;
    const mapMarkers = markers.flatMap((marker, index) => {
      const type = marker.type || 'location';
      const position = toMapPosition(marker.position ?? marker);
      if (!position) return [];

      const heading = Number.isFinite(Number(marker.heading)) ? Number(marker.heading) : 0;
      const element = createMarkerElement(type, heading, getMarkerTitle(marker, type), {
        vehicle: marker.vehicle,
        label: marker.label,
        pulse: marker.pulse
      });
      const markerInstance = new Marker({
        element,
        anchor: type === 'user' || type === 'driver' ? 'center' : 'bottom'
      })
        .setLngLat([position[1], position[0]])
        .addTo(map);

      if (marker.onClick) element.addEventListener('click', marker.onClick);
      return [{ id: marker.id ?? `${type}-${index}`, element, instance: markerInstance, onClick: marker.onClick }];
    });

    return () => {
      mapMarkers.forEach(({ element, instance, onClick }) => {
        if (onClick) element.removeEventListener('click', onClick);
        instance.remove();
      });
    };
  }, [map, markers]);

  return null;
}
