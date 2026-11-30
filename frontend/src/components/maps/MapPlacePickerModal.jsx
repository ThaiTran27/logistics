import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, LocateFixed, MapPin, X } from 'lucide-react';
import BaseLogisticsMap from './BaseLogisticsMap.jsx';
import { GOVAP_MAP_CENTER, isWithinGovapServiceArea } from '../../utils/govapMap.js';
import { toMapPosition } from './mapUtils.js';

function getInitialCenter(value) {
  return toMapPosition(value) || GOVAP_MAP_CENTER;
}

export default function MapPlacePickerModal({
  title,
  value,
  onClose,
  onConfirm,
  onOutside
}) {
  const [initialCenter] = useState(() => getInitialCenter(value));
  const [center, setCenter] = useState(initialCenter);
  const [address, setAddress] = useState(value?.address || '');
  const [lookupStatus, setLookupStatus] = useState('Đang tìm địa chỉ...');
  const [lookupError, setLookupError] = useState('');
  const lastLookupStarted = useRef(0);
  const isWithinServiceArea = isWithinGovapServiceArea(center[0], center[1]);
  const handleCenterChange = useCallback(({ lat, lng }) => {
    const position = toMapPosition([lat, lng]);
    if (!position) return;
    setCenter((current) => {
      return current[0] === position[0] && current[1] === position[1] ? current : position;
    });
    setAddress('');
    setLookupStatus('Đang tìm địa chỉ...');
    setLookupError('');
  }, []);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timeUntilAllowedLookup = Math.max(0, 1100 - (Date.now() - lastLookupStarted.current));
    const timeoutId = window.setTimeout(async () => {
      setLookupStatus('Đang tìm địa chỉ...');
      setLookupError('');
      try {
        lastLookupStarted.current = Date.now();
        const query = new URLSearchParams({
          format: 'jsonv2',
          lat: String(center[0]),
          lon: String(center[1]),
          zoom: '18',
          addressdetails: '1'
        });
        const response = await fetch(`https://nominatim.openstreetmap.org/reverse?${query}`, {
          signal: controller.signal,
          headers: { Accept: 'application/json', 'Accept-Language': 'vi' }
        });
        if (!response.ok) throw new Error(`Dịch vụ tra địa chỉ trả về HTTP ${response.status}.`);
        const result = await response.json();
        if (!result.display_name) throw new Error('Không tìm thấy địa chỉ tại vị trí này.');
        setAddress(result.display_name);
        setLookupStatus('Đã tìm thấy địa chỉ.');
      } catch (error) {
        if (error.name === 'AbortError') return;
        setLookupStatus('');
        setLookupError(error.message || 'Không thể tra địa chỉ lúc này.');
      }
    }, Math.max(1000, timeUntilAllowedLookup));

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [center]);

  const centerOnGps = () => {
    if (!navigator.geolocation) {
      setLookupError('Thiết bị không hỗ trợ định vị GPS.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => setCenter([coords.latitude, coords.longitude]),
      (error) => setLookupError(error.message || 'Không thể lấy vị trí GPS.'),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 }
    );
  };

  const confirmLocation = () => {
    if (!isWithinServiceArea) {
      onOutside?.();
      return;
    }
    if (!address.trim()) {
      setLookupError('Chưa có địa chỉ để xác nhận. Hãy kéo bản đồ hoặc thử lại.');
      return;
    }
    onConfirm({ lat: center[0], lng: center[1], address });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-white"
      role="dialog"
      aria-modal="true"
      aria-label={`Chọn ${title.toLocaleLowerCase('vi')}`}
    >
      <header className="relative z-10 flex min-h-14 items-center justify-between border-b border-slate-200 bg-white px-4 py-2 shadow-sm">
        <button
          type="button"
          onClick={onClose}
          className="flex h-10 w-10 items-center justify-center rounded-full text-slate-700 hover:bg-slate-100"
          aria-label="Đóng bản đồ"
        >
          <ArrowLeft size={21} />
        </button>
        <h2 className="truncate px-3 text-center text-base font-black text-slate-900">{title}</h2>
        <button
          type="button"
          onClick={onClose}
          className="flex h-10 w-10 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100"
          aria-label="Đóng"
        >
          <X size={20} />
        </button>
      </header>

      <div className="relative min-h-0 flex-1">
        <BaseLogisticsMap
          center={center}
          zoom={16}
          className="h-full w-full"
          fitRoute={false}
          showControls={false}
          onCenterChange={handleCenterChange}
          title={title}
        />
        <div className="map-center-pin" aria-hidden="true">
          <MapPin size={42} fill="#2563eb" stroke="white" strokeWidth={2.2} />
        </div>
        <button
          type="button"
          onClick={centerOnGps}
          className="absolute right-4 top-4 z-[1000] flex h-12 w-12 items-center justify-center rounded-full bg-white text-slate-700 shadow-lg ring-1 ring-slate-200"
          aria-label="Đưa bản đồ về vị trí GPS"
          title="Vị trí GPS"
        >
          <LocateFixed size={21} />
        </button>
        <div className="absolute left-1/2 top-4 z-[1000] -translate-x-1/2 rounded-full bg-white/95 px-3 py-2 text-xs font-semibold text-slate-600 shadow-md">
          Kéo bản đồ để đặt ghim
        </div>
      </div>

      <section className="relative z-10 space-y-3 border-t border-slate-200 bg-white px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4 shadow-[0_-8px_24px_rgba(15,23,42,0.12)]">
        <div className="min-h-12">
          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Địa chỉ đã chọn</p>
          <p className="mt-1 line-clamp-2 text-sm font-semibold text-slate-900">
            {address || 'Đang xác định địa chỉ...'}
          </p>
          {lookupStatus && <p role="status" className="mt-1 text-xs text-slate-500">{lookupStatus}</p>}
          {lookupError && <p role="alert" className="mt-1 text-xs font-medium text-rose-700">{lookupError}</p>}
          {!isWithinServiceArea && (
            <p role="status" className="mt-1 text-xs font-semibold text-rose-700">
              Hiện chỉ nhận điểm trong khu vực phục vụ Gò Vấp.
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={confirmLocation}
          disabled={!isWithinServiceArea || !address.trim()}
          className="w-full rounded-xl bg-blue-600 px-4 py-3.5 text-sm font-black text-white shadow-md shadow-blue-600/20 hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none"
        >
          Xác nhận điểm này
        </button>
      </section>
    </div>
  );
}
