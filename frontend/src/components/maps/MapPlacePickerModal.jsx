import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Circle,
  Heart,
  LocateFixed,
  MapPin,
  Package,
  Search,
  X
} from 'lucide-react';
import BaseLogisticsMap from './BaseLogisticsMap.jsx';
import {
  GOVAP_MAP_BOUNDS,
  GOVAP_MAP_CENTER,
  isWithinGovapServiceArea
} from '../../utils/govapMap.js';
import { toMapPosition } from './mapUtils.js';

const PHOTON_API_URL = 'https://photon.komoot.io/api/';
const PHOTON_REVERSE_URL = 'https://photon.komoot.io/reverse';
const PHOTON_REQUEST_INTERVAL = 1100;

function waitForNextPhotonRequest(lastRequestStarted, signal) {
  const wait = Math.max(0, PHOTON_REQUEST_INTERVAL - (Date.now() - lastRequestStarted.current));
  if (!wait) return Promise.resolve();

  return new Promise((resolve, reject) => {
    const onAbort = () => {
      window.clearTimeout(timeoutId);
      reject(new DOMException('The request was aborted.', 'AbortError'));
    };
    const timeoutId = window.setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, wait);
    if (signal.aborted) onAbort();
    else signal.addEventListener('abort', onAbort, { once: true });
  });
}

async function fetchPhotonFeatures(url, lastRequestStarted, signal) {
  await waitForNextPhotonRequest(lastRequestStarted, signal);
  if (signal.aborted) throw new DOMException('The request was aborted.', 'AbortError');
  lastRequestStarted.current = Date.now();
  const response = await fetch(url, {
    signal,
    headers: { Accept: 'application/json' }
  });
  if (!response.ok) throw new Error(`Photon trả về HTTP ${response.status}.`);
  const result = await response.json();
  return result.features || [];
}

function getInitialCenter(value) {
  return toMapPosition(value) || GOVAP_MAP_CENTER;
}

function describePlace(properties = {}) {
  const primary = properties.name
    || [properties.housenumber, properties.street].filter(Boolean).join(' ')
    || properties.street
    || properties.locality
    || properties.district
    || properties.city
    || 'Vị trí đã chọn';
  const detail = [
    properties.name && [properties.housenumber, properties.street].filter(Boolean).join(' '),
    properties.suburb || properties.district,
    properties.city,
    properties.state
  ].filter(Boolean).filter((value, index, list) => list.indexOf(value) === index).join(', ');

  return { primary, detail: detail || properties.country || 'Địa chỉ gần vị trí ghim' };
}

function distanceInMeters(first, second) {
  const radians = (degrees) => degrees * Math.PI / 180;
  const latitudeDelta = radians(second[0] - first[0]);
  const longitudeDelta = radians(second[1] - first[1]);
  const arc = Math.sin(latitudeDelta / 2) ** 2
    + Math.cos(radians(first[0])) * Math.cos(radians(second[0]))
    * Math.sin(longitudeDelta / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(arc), Math.sqrt(1 - arc));
}

function toPhotonPlace(feature, index) {
  const position = toMapPosition([
    feature?.geometry?.coordinates?.[1],
    feature?.geometry?.coordinates?.[0]
  ]);
  if (!position) return null;

  const { primary, detail } = describePlace(feature.properties);
  return {
    id: feature.properties?.osm_id
      ? `${feature.properties.osm_type || 'osm'}-${feature.properties.osm_id}`
      : `${position[0]}-${position[1]}-${index}`,
    position,
    primary,
    detail,
    address: [primary, detail].filter(Boolean).join(', ')
  };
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
  const [fallbackAddress, setFallbackAddress] = useState(value?.address || '');
  const [places, setPlaces] = useState([]);
  const [selectedPlace, setSelectedPlace] = useState(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isMapMoving, setIsMapMoving] = useState(false);
  const [isLoadingPlaces, setIsLoadingPlaces] = useState(true);
  const [lookupError, setLookupError] = useState('');
  const lastRequestStarted = useRef(0);
  const centerRef = useRef(initialCenter);
  const searchInputRef = useRef(null);
  const isWithinServiceArea = isWithinGovapServiceArea(center[0], center[1]);
  const selectedAddress = selectedPlace?.address || fallbackAddress;
  const modalTitle = `Chọn ${title.toLocaleLowerCase('vi')}`;
  const isShortSearch = searchOpen && searchQuery.trim().length > 0 && searchQuery.trim().length < 3;
  const handleCenterChange = useCallback(({ lat, lng }) => {
    const position = toMapPosition([lat, lng]);
    if (!position) return;
    if (centerRef.current[0] === position[0] && centerRef.current[1] === position[1]) return;
    centerRef.current = position;
    setCenter(position);
    setSelectedPlace(null);
    setFallbackAddress('');
    setPlaces([]);
    setIsLoadingPlaces(true);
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
    if (!searchOpen) return;
    searchInputRef.current?.focus();
  }, [searchOpen]);

  useEffect(() => {
    const controller = new AbortController();
    const normalizedQuery = searchQuery.trim();
    if (isShortSearch) return () => controller.abort();
    const timeoutId = window.setTimeout(async () => {
      setIsLoadingPlaces(true);
      setLookupError('');
      try {
        const query = new URLSearchParams({ limit: '4' });
        let nearbyPlaces;
        if (searchOpen && normalizedQuery) {
          query.set('q', normalizedQuery);
          query.set('lat', String(center[0]));
          query.set('lon', String(center[1]));
          query.set('bbox', GOVAP_MAP_BOUNDS.toBBoxString());
          nearbyPlaces = (await fetchPhotonFeatures(
            `${PHOTON_API_URL}?${query}`,
            lastRequestStarted,
            controller.signal
          ))
            .map(toPhotonPlace)
            .filter(Boolean);
        } else {
          query.set('lat', String(center[0]));
          query.set('lon', String(center[1]));
          const reverseFeatures = await fetchPhotonFeatures(
            `${PHOTON_REVERSE_URL}?${query}`,
            lastRequestStarted,
            controller.signal
          );
          const reversePlace = toPhotonPlace(reverseFeatures[0], 0);
          nearbyPlaces = reversePlace
            ? [{
              ...reversePlace,
              id: `center-${center[0]}-${center[1]}`,
              position: center
            }]
            : [];
          const properties = reverseFeatures[0]?.properties || {};
          const nearbyQuery = [
            properties.street || properties.name,
            properties.suburb || properties.district,
            properties.city
          ].filter(Boolean).join(', ');
          if (nearbyQuery) {
            const nearbyParams = new URLSearchParams({
              q: nearbyQuery,
              lat: String(center[0]),
              lon: String(center[1]),
              bbox: GOVAP_MAP_BOUNDS.toBBoxString(),
              limit: '4'
            });
            const nearbyFeatures = await fetchPhotonFeatures(
              `${PHOTON_API_URL}?${nearbyParams}`,
              lastRequestStarted,
              controller.signal
            );
            const additionalPlaces = nearbyFeatures
              .map(toPhotonPlace)
              .filter(Boolean);
            nearbyPlaces = [
              ...nearbyPlaces,
              ...additionalPlaces.filter((place) => (
                distanceInMeters(center, place.position) <= 2500
                && distanceInMeters(center, place.position) > 35
                && isWithinGovapServiceArea(...place.position)
                && !nearbyPlaces.some((nearbyPlace) => nearbyPlace.id === place.id)
              )).sort((first, second) => (
                distanceInMeters(center, first.position) - distanceInMeters(center, second.position)
              ))
            ].slice(0, 4);
          }
        }
        nearbyPlaces = nearbyPlaces.filter((place) => (
          isWithinGovapServiceArea(...place.position)
        ));
        if (!controller.signal.aborted) {
          setPlaces(nearbyPlaces);
          setSelectedPlace((current) => {
            if (current) return current;
            return searchOpen && normalizedQuery ? null : nearbyPlaces[0] || null;
          });
          setIsLoadingPlaces(false);
        }
      } catch (error) {
        if (error.name === 'AbortError') return;
        if (!controller.signal.aborted) {
          setPlaces([]);
          setIsLoadingPlaces(false);
          setLookupError(error.message || 'Không thể tìm địa điểm gần đây.');
        }
      }
    }, 450);

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [center, isShortSearch, searchOpen, searchQuery]);

  const centerOnGps = () => {
    if (!navigator.geolocation) {
      setLookupError('Thiết bị không hỗ trợ định vị GPS.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const position = [coords.latitude, coords.longitude];
        centerRef.current = position;
        setCenter(position);
        setSelectedPlace(null);
        setFallbackAddress('');
        setPlaces([]);
        setIsLoadingPlaces(true);
      },
      (error) => setLookupError(error.message || 'Không thể lấy vị trí GPS.'),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 }
    );
  };

  const selectPlace = (place) => {
    centerRef.current = place.position;
    setCenter(place.position);
    setSelectedPlace(place);
    setFallbackAddress('');
    setSearchOpen(false);
    setSearchQuery('');
    setLookupError('');
  };

  const confirmLocation = () => {
    if (!isWithinServiceArea) {
      onOutside?.();
      return;
    }
    if (!selectedAddress.trim()) {
      setLookupError('Chọn một địa điểm gợi ý hoặc kéo bản đồ để tìm địa chỉ.');
      return;
    }
    onConfirm({ lat: center[0], lng: center[1], address: selectedAddress });
  };

  const isPlaceSelected = (place) => selectedPlace?.id === place.id;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-white"
      role="dialog"
      aria-modal="true"
      aria-label={modalTitle}
    >
      <div className="relative min-h-0 flex-1">
        <BaseLogisticsMap
          center={center}
          zoom={16}
          className="h-full w-full"
          fitRoute={false}
          showControls={false}
          onCenterChange={handleCenterChange}
          onMapMovingChange={setIsMapMoving}
          title={modalTitle}
        />
        <button
          type="button"
          onClick={onClose}
          className="absolute left-4 top-4 z-[1000] flex h-10 w-10 items-center justify-center rounded-full bg-white text-slate-800 shadow-md hover:bg-indigo-50"
          aria-label="Quay lại"
        >
          <ArrowLeft size={20} />
        </button>
        <button
          type="button"
          onClick={centerOnGps}
          className="absolute bottom-4 right-4 z-[1000] flex h-11 w-11 items-center justify-center rounded-full bg-white text-slate-700 shadow-lg ring-1 ring-slate-200 hover:bg-indigo-50"
          aria-label="Đưa bản đồ về vị trí GPS"
          title="Vị trí GPS"
        >
          <LocateFixed size={20} />
        </button>
        <div className={`map-center-pin ${isMapMoving ? 'map-center-pin--moving' : ''}`} aria-hidden="true">
          <span className="map-center-pin__drop">
            <Package size={18} strokeWidth={2.2} />
            <Heart className="map-center-pin__heart" size={9} fill="white" strokeWidth={2.5} />
          </span>
          <span className="map-center-pin__tip" />
          <span className="map-center-pin__ground" />
        </div>
      </div>

      <section className="relative z-10 flex max-h-[58vh] shrink-0 flex-col rounded-t-3xl border-t border-indigo-100 bg-white px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4 shadow-[0_-8px_24px_rgba(79,70,229,0.12)] sm:px-6">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-lg font-black text-slate-900">{modalTitle}</h2>
            <p className="mt-0.5 truncate text-xs text-slate-500">
              {selectedAddress || 'Chọn một địa chỉ gợi ý gần ghim'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              const nextOpen = !searchOpen;
              setSearchOpen(nextOpen);
              setPlaces([]);
              setIsLoadingPlaces(true);
              if (nextOpen) {
                setSelectedPlace(null);
                setFallbackAddress('');
              }
              setSearchQuery('');
              setLookupError('');
            }}
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${searchOpen ? 'bg-indigo-100 text-indigo-700' : 'bg-white text-slate-600'} hover:bg-indigo-50`}
            aria-label={searchOpen ? 'Đóng tìm kiếm' : 'Tìm địa chỉ'}
            aria-expanded={searchOpen}
          >
            {searchOpen ? <X size={19} /> : <Search size={19} />}
          </button>
        </div>

        {searchOpen && (
          <label className="mb-3 flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50/60 px-3 py-2.5 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-100">
            <Search size={17} className="shrink-0 text-indigo-600" />
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onChange={(event) => {
                const query = event.target.value.trim();
                setSearchQuery(event.target.value);
                setSelectedPlace(null);
                setFallbackAddress('');
                setPlaces([]);
                setIsLoadingPlaces(!query || query.length >= 3);
              }}
              placeholder="Tìm đường, địa điểm..."
              className="min-w-0 flex-1 border-0 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:ring-0"
            />
          </label>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {isShortSearch ? (
            <p role="status" className="py-5 text-center text-sm font-medium text-slate-500">
              Nhập ít nhất 3 ký tự để tìm địa chỉ.
            </p>
          ) : isLoadingPlaces ? (
            <p role="status" className="py-5 text-center text-sm font-medium text-slate-500">
              Đang tìm địa điểm gần đây...
            </p>
          ) : places.length ? (
            <div className="space-y-2">
              {places.slice(0, 4).map((place) => (
                <button
                  type="button"
                  key={place.id}
                  onClick={() => selectPlace(place)}
                  className={`flex w-full items-start gap-3 rounded-2xl p-3 text-left transition-colors ${isPlaceSelected(place) ? 'bg-indigo-50' : 'bg-white hover:bg-slate-50'}`}
                  aria-pressed={isPlaceSelected(place)}
                >
                  <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${isPlaceSelected(place) ? 'bg-indigo-100 text-indigo-600' : 'bg-slate-100 text-slate-700'}`}>
                    {isPlaceSelected(place) ? <MapPin size={18} fill="currentColor" /> : <Circle size={11} fill="currentColor" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold text-slate-900">{place.primary}</span>
                    <span className="mt-0.5 line-clamp-2 block text-xs leading-relaxed text-slate-500">{place.detail}</span>
                  </span>
                  {isPlaceSelected(place) && <Check size={17} className="mt-1 shrink-0 text-indigo-600" />}
                </button>
              ))}
            </div>
          ) : (
            <div className="py-4 text-center">
              <p role={lookupError ? 'alert' : 'status'} className="text-sm font-medium text-slate-500">
                {lookupError || 'Không tìm thấy địa điểm gần vị trí này.'}
              </p>
            </div>
          )}
          {!isWithinServiceArea && (
            <p role="status" className="mt-2 text-center text-xs font-semibold text-rose-700">
              Chỉ nhận điểm trong khu vực phục vụ Gò Vấp.
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={confirmLocation}
          disabled={!isWithinServiceArea || !selectedAddress.trim()}
          className="mt-3 w-full rounded-xl bg-indigo-600 px-4 py-3.5 text-sm font-black text-white shadow-md shadow-indigo-600/20 hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none"
        >
          Xác nhận điểm đến
        </button>
      </section>
    </div>
  );
}
