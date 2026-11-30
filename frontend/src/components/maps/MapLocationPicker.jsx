import { useState } from 'react';
import { GeoJSON } from 'react-leaflet';
import BaseLogisticsMap from './BaseLogisticsMap.jsx';
import { GOVAP_MAP_CENTER, GOVAP_WARDS, isWithinGovapServiceArea } from '../../utils/govapMap.js';

export default function MapLocationPicker(props) {
  const { value } = props;
  return <MapLocationPickerForm key={`${value.lat}:${value.lng}`} {...props} />;
}

function MapLocationPickerForm({ value, onSelect, onOutside }) {
  const [latitude, setLatitude] = useState(String(value.lat ?? ''));
  const [longitude, setLongitude] = useState(String(value.lng ?? ''));
  const parsedLatitude = Number(latitude);
  const parsedLongitude = Number(longitude);
  const coordinatesValid = latitude.trim() !== ''
    && longitude.trim() !== ''
    && Number.isFinite(parsedLatitude)
    && Number.isFinite(parsedLongitude)
    && parsedLatitude >= -90 && parsedLatitude <= 90
    && parsedLongitude >= -180 && parsedLongitude <= 180;
  const positionWithinServiceArea = coordinatesValid
    && isWithinGovapServiceArea(parsedLatitude, parsedLongitude);

  const selectCoordinates = () => {
    if (!coordinatesValid) {
      window.alert('Vui lòng nhập tọa độ hợp lệ.');
      return;
    }
    if (!positionWithinServiceArea) {
      onOutside?.();
      return;
    }
    onSelect(parsedLatitude, parsedLongitude);
  };

  const selectMapPoint = ({ lat, lng }) => {
    if (!isWithinGovapServiceArea(lat, lng)) {
      onOutside?.();
      return;
    }
    setLatitude(String(lat.toFixed(6)));
    setLongitude(String(lng.toFixed(6)));
  };

  const googleMapsUrl = coordinatesValid
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${parsedLatitude},${parsedLongitude}`)}`
    : 'https://www.google.com/maps';

  return (
    <div className="space-y-3">
      <div className="h-64 overflow-hidden rounded-xl border border-slate-200">
        <BaseLogisticsMap
          center={GOVAP_MAP_CENTER}
          zoom={12}
          className="h-full w-full"
          fitRoute={false}
          onMapClick={selectMapPoint}
          markers={positionWithinServiceArea
            ? [{ id: 'selected-pickup', position: [parsedLatitude, parsedLongitude], type: 'pickup', title: 'Vị trí đã chọn' }]
            : []}
        >
          <GeoJSON
            data={GOVAP_WARDS}
            interactive={false}
            style={{ color: '#dc2626', weight: 2, opacity: 0.9, fillOpacity: 0.02 }}
          />
        </BaseLogisticsMap>
      </div>
      <p className="text-xs font-semibold text-red-700">Viền đỏ: khu vực nhận đơn tại Gò Vấp. Bấm vào bản đồ để chọn vị trí.</p>
      <p className="text-xs text-slate-600">
        Có thể nhập tọa độ GPS hoặc mở Google Maps để tra cứu tọa độ.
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
          Tra cứu trên Google Maps
        </a>
      </div>
    </div>
  );
}
