import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Circle,
  EllipsisVertical,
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
  findGovapWard,
  isWithinGovapServiceArea
} from '../../utils/govapMap.js';
import { toMapPosition } from './mapUtils.js';

const NOMINATIM_URL = 'https://nominatim.openstreetmap.org';
const BIG_DATA_CLOUD_URL = 'https://api.bigdatacloud.net/data/reverse-geocode-client';
const NOMINATIM_MIN_INTERVAL = 1000;

function getInitialCenter(value) {
  return toMapPosition(value) || GOVAP_MAP_CENTER;
}

function getCoordinateText(position) {
  return `${position[0].toFixed(6)}, ${position[1].toFixed(6)}`;
}

function getLocalFallback(position) {
  const wardName = findGovapWard(position[0], position[1])?.properties?.fullName;
  const ward = wardName || 'Phường Gò Vấp';
  return {
    primary: `Khu vực ${ward}`,
    neighborhood: ward,
    district: 'Quận Gò Vấp',
    city: 'Thành phố Hồ Chí Minh'
  };
}

function normalizeBigDataAddress(data, position) {
  const resolvedLocality = data.locality || data.city || data.principalSubdivision;
  if (!resolvedLocality) throw new Error('BigDataCloud không trả thông tin khu vực.');
  const fallback = getLocalFallback(position);
  return {
    primary: `Khu vực ${data.locality || fallback.neighborhood}`,
    neighborhood: data.locality || fallback.neighborhood,
    district: fallback.district,
    city: data.city || data.principalSubdivision || fallback.city
  };
}

function normalizeOsmAddress(data, position) {
  const address = data.address || {};
  const fallback = getLocalFallback(position);
  const road = address.road || address.pedestrian || address.residential || address.footway;
  const streetAddress = [address.house_number, road].filter(Boolean).join(' ');
  const neighborhood = address.suburb
    || address.city_district
    || address.neighbourhood
    || fallback.neighborhood;
  const district = address.city_district
    || address.county
    || address.district
    || fallback.district;
  const city = address.city || address.state || fallback.city;
  const fallbackName = address.suburb || address.city_district || address.neighbourhood || neighborhood;
  if (!streetAddress && !road && !address.neighbourhood && !address.suburb
    && !address.city_district && !address.city && !address.state
    && !address.county && !address.district) {
    throw new Error('OpenStreetMap không trả thông tin khu vực.');
  }

  return {
    primary: streetAddress || road || `Khu vực ${fallbackName}`,
    neighborhood,
    district,
    city
  };
}

function getReverseGeocodeUrls(position) {
  const bigDataQuery = new URLSearchParams({
    latitude: String(position[0]),
    longitude: String(position[1]),
    localityLanguage: 'vi'
  });
  const osmQuery = new URLSearchParams({
    format: 'jsonv2',
    lat: String(position[0]),
    lon: String(position[1]),
    zoom: '18',
    addressdetails: '1'
  });
  return [
    `${BIG_DATA_CLOUD_URL}?${bigDataQuery}`,
    `${NOMINATIM_URL}/reverse?${osmQuery}`
  ];
}

async function fetchNominatim(url, nextRequestAt, signal) {
  await waitForNominatimSlot(nextRequestAt, signal);
  if (signal.aborted) throw new DOMException('The request was aborted.', 'AbortError');
  return fetchJson(url, signal);
}

async function getFirstReverseAddress(position, nextRequestAt, signal) {
  const [bigDataUrl, osmUrl] = getReverseGeocodeUrls(position);
  const bigDataController = new AbortController();
  const osmController = new AbortController();
  const abortRequests = () => {
    bigDataController.abort();
    osmController.abort();
  };
  signal.addEventListener('abort', abortRequests, { once: true });

  try {
    const results = await Promise.any([
      fetchJson(bigDataUrl, bigDataController.signal)
        .then((data) => normalizeBigDataAddress(data, position)),
      fetchNominatim(osmUrl, nextRequestAt, osmController.signal)
        .then((data) => normalizeOsmAddress(data, position))
    ]);
    if (!results.primary && !results.neighborhood && !results.district && !results.city) {
      throw new Error('Hai dịch vụ không trả về thông tin địa chỉ.');
    }
    return results;
  } finally {
    signal.removeEventListener('abort', abortRequests);
    abortRequests();
  }
}

function waitForNominatimSlot(nextRequestAt, signal) {
  const now = Date.now();
  const requestAt = Math.max(now, nextRequestAt.current);
  nextRequestAt.current = requestAt + NOMINATIM_MIN_INTERVAL;
  const wait = requestAt - now;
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

async function fetchJson(url, signal, timeoutMs = 1400) {
  const controller = new AbortController();
  const abortRequest = () => controller.abort();
  const timeoutId = window.setTimeout(abortRequest, timeoutMs);
  signal.addEventListener('abort', abortRequest, { once: true });
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' }
    });
    if (!response.ok) throw new Error(`Dịch vụ địa chỉ trả về HTTP ${response.status}.`);
    return await response.json();
  } finally {
    window.clearTimeout(timeoutId);
    signal.removeEventListener('abort', abortRequest);
  }
}

function toSearchPlace(result, index) {
  const position = toMapPosition([result?.lat, result?.lon]);
  if (!position || !result.display_name) return null;
  const address = result.display_name;
  return {
    id: `${result.place_id || 'nominatim'}-${index}`,
    position,
    primary: address.split(',')[0],
    detail: address,
    address
  };
}

const MapCenterPin = memo(function MapCenterPin({ isMoving }) {
  return (
    <div className={`map-center-pin ${isMoving ? 'map-center-pin--moving' : ''}`} aria-hidden="true">
      <span className="map-center-pin__drop">
        <Package size={18} strokeWidth={2.2} />
        <Heart className="map-center-pin__heart" size={9} fill="white" strokeWidth={2.5} />
      </span>
      <span className="map-center-pin__tip" />
      <span className="map-center-pin__target"><span /></span>
    </div>
  );
});

export default function MapPlacePickerModal({
  title,
  value,
  onClose,
  onConfirm,
  onOutside
}) {
  const [initialCenter] = useState(() => getInitialCenter(value));
  const [center, setCenter] = useState(initialCenter);
  const [flyToPosition, setFlyToPosition] = useState(null);
  const [userPosition, setUserPosition] = useState(null);
  const [reverseAddress, setReverseAddress] = useState(() => getLocalFallback(initialCenter));
  const [selectedChoice, setSelectedChoice] = useState('address');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [isSearchLoading, setIsSearchLoading] = useState(false);
  const [isMapMoving, setIsMapMoving] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const nextNominatimRequestAt = useRef(0);
  const isInitialReverseLookup = useRef(true);
  const centerRef = useRef(initialCenter);
  const searchInputRef = useRef(null);
  const isWithinServiceArea = isWithinGovapServiceArea(center[0], center[1]);
  const modalTitle = `Chọn ${title.toLocaleLowerCase('vi')}`;
  const modalSubtitle = title.toLocaleLowerCase('vi').includes('lấy')
    ? 'Xác nhận hoặc thay đổi điểm lấy hàng của bạn'
    : 'Xác nhận hoặc thay đổi điểm đến của bạn';
  const isShortSearch = searchOpen && searchQuery.trim().length > 0
    && searchQuery.trim().length < 3;
  const coordinateText = getCoordinateText(center);
  const shortLabel = reverseAddress.primary || getLocalFallback(center).primary;
  const locality = [
    reverseAddress.neighborhood,
    reverseAddress.district,
    reverseAddress.city
  ].filter(Boolean).join(', ');
  const areaName = [
    reverseAddress.neighborhood,
    reverseAddress.district,
    reverseAddress.city
  ].filter(Boolean).join(', ');
  const choices = useMemo(() => ([
    {
      id: 'address',
      primary: shortLabel,
      detail: locality,
      address: shortLabel
    },
    {
      id: 'area',
      primary: areaName,
      detail: areaName,
      address: areaName
    },
    {
      id: 'coordinates',
      primary: 'Tọa độ GPS chính xác',
      detail: coordinateText,
      address: `Tọa độ GPS: ${coordinateText}`
    }
  ]), [
    areaName,
    coordinateText,
    locality,
    shortLabel
  ]);
  const selectedAddress = choices.find((choice) => choice.id === selectedChoice)?.address
    || choices.find((choice) => choice.id === 'coordinates').address;

  const handleCenterChange = useCallback(({ lat, lng }) => {
    const position = toMapPosition([lat, lng]);
    if (!position) return;
    if (centerRef.current[0] === position[0] && centerRef.current[1] === position[1]) return;
    centerRef.current = position;
    setCenter(position);
    setReverseAddress(getLocalFallback(position));
    setSelectedChoice('address');
    setSearchResults([]);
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
    if (!navigator.geolocation) return undefined;
    let active = true;
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const position = toMapPosition([coords.latitude, coords.longitude]);
        if (active && position) setUserPosition(position);
      },
      () => {},
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
    );
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!searchOpen) return;
    searchInputRef.current?.focus();
  }, [searchOpen]);

  useEffect(() => {
    const controller = new AbortController();
    const delay = isInitialReverseLookup.current ? 0 : 400;
    isInitialReverseLookup.current = false;
    const timeoutId = window.setTimeout(() => {
      setLookupError('');
      getFirstReverseAddress(center, nextNominatimRequestAt, controller.signal)
        .then((address) => {
          if (!controller.signal.aborted) setReverseAddress(address);
        })
        .catch((error) => {
          if (error.name !== 'AbortError' && !controller.signal.aborted) {
            setReverseAddress(getLocalFallback(center));
            setLookupError('Không kết nối được dịch vụ địa chỉ; đang dùng khu vực gần nhất.');
          }
        });
    }, delay);
    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [center]);

  useEffect(() => {
    const queryText = searchQuery.trim();
    if (!searchOpen || queryText.length < 3) return undefined;

    const controller = new AbortController();
    const timeoutId = window.setTimeout(async () => {
      try {
        const query = new URLSearchParams({
          q: queryText,
          format: 'jsonv2',
          addressdetails: '1',
          limit: '5',
          viewbox: GOVAP_MAP_BOUNDS.toBBoxString(),
          bounded: '1'
        });
        const results = await fetchNominatim(
          `${NOMINATIM_URL}/search?${query}`,
          nextNominatimRequestAt,
          controller.signal
        );
        if (!controller.signal.aborted) {
          setSearchResults(results.map(toSearchPlace).filter(Boolean));
          setIsSearchLoading(false);
        }
      } catch (error) {
        if (error.name !== 'AbortError' && !controller.signal.aborted) {
          setSearchResults([]);
          setIsSearchLoading(false);
          setLookupError(error.message || 'Không thể tìm địa chỉ.');
        }
      }
    }, 400);

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [searchOpen, searchQuery]);

  const centerOnGps = () => {
    if (!navigator.geolocation) {
      setLookupError('Thiết bị không hỗ trợ định vị GPS.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const position = toMapPosition([coords.latitude, coords.longitude]);
        if (!position) return;
        setUserPosition(position);
        setFlyToPosition(position);
      },
      (error) => setLookupError(error.message || 'Không thể lấy vị trí GPS.'),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 }
    );
  };

  const selectSearchResult = (place) => {
    setFlyToPosition(place.position);
    setSearchOpen(false);
    setSearchQuery('');
    setSearchResults([]);
    setSelectedChoice('address');
  };

  const confirmLocation = () => {
    if (!isWithinServiceArea) {
      onOutside?.();
      return;
    }
    onConfirm({ lat: center[0], lng: center[1], address: selectedAddress });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-white"
      role="dialog"
      aria-modal="true"
      aria-label={modalTitle}
    >
      <div className="relative min-h-0 flex-1">
        <BaseLogisticsMap
          center={initialCenter}
          markers={userPosition ? [{ id: 'user-location', type: 'user', position: userPosition }] : []}
          flyToPosition={flyToPosition}
          zoom={16}
          className="h-full w-full"
          fitRoute={false}
          showControls={false}
          onCenterChange={handleCenterChange}
          onMapMovingChange={setIsMapMoving}
          updateViewport={false}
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
        <MapCenterPin isMoving={isMapMoving} />
      </div>

      <section className="relative z-10 flex max-h-[58vh] shrink-0 flex-col rounded-t-3xl bg-white px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-5 shadow-2xl sm:px-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-lg font-bold text-gray-900">{modalTitle}</h2>
            <p className="mt-0.5 truncate text-xs text-gray-500">{modalSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              const nextOpen = !searchOpen;
              setSearchOpen(nextOpen);
              setSearchQuery('');
              setSearchResults([]);
              setIsSearchLoading(false);
              setLookupError('');
            }}
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${searchOpen ? 'bg-indigo-50 text-indigo-700' : 'bg-white text-gray-700'} hover:bg-gray-100`}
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
                setSearchResults([]);
                setIsSearchLoading(query.length >= 3);
              }}
              placeholder="Tìm đường, địa điểm..."
              className="min-w-0 flex-1 border-0 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:ring-0"
            />
          </label>
        )}

        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain">
          {isShortSearch && (
            <p role="status" className="pb-2 text-center text-sm font-medium text-slate-500">
              Nhập ít nhất 3 ký tự để tìm địa chỉ.
            </p>
          )}
          {searchOpen && searchQuery.trim().length >= 3 && (
            <p role={lookupError ? 'alert' : 'status'} className="py-2 text-center text-sm font-medium text-slate-500">
              {lookupError || (isSearchLoading
                ? 'Đang tìm địa chỉ...'
                : searchResults.length
                  ? 'Chọn kết quả tìm kiếm hoặc một gợi ý bên dưới.'
                  : 'Không tìm thấy địa chỉ phù hợp.')}
            </p>
          )}
          <div className="space-y-2">
            {searchResults.map((place) => (
              <button
                type="button"
                key={place.id}
                onClick={() => selectSearchResult(place)}
                className="flex w-full items-start gap-3 rounded-2xl bg-white p-3 text-left transition-colors hover:bg-slate-50"
              >
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700">
                  <Circle size={11} fill="currentColor" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold text-slate-900">{place.primary}</span>
                  <span className="mt-0.5 line-clamp-2 block text-xs leading-relaxed text-slate-500">{place.detail}</span>
                </span>
                <EllipsisVertical size={18} className="mt-1 shrink-0 text-gray-400" />
              </button>
            ))}
            {choices.map((choice) => {
              if (!choice.primary) return null;
              const isSelected = selectedChoice === choice.id;
              return (
                <button
                  type="button"
                  key={choice.id}
                  onClick={() => setSelectedChoice(choice.id)}
                  className={`flex w-full items-start gap-3 rounded-2xl p-3 text-left transition-colors ${isSelected ? 'bg-indigo-50' : 'bg-white hover:bg-gray-50'}`}
                  aria-pressed={isSelected}
                >
                  <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center ${isSelected ? 'text-indigo-600' : 'text-gray-800'}`}>
                    {isSelected ? (
                      <MapPin size={21} fill="currentColor" />
                    ) : (
                      <span className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-gray-800">
                        <span className="h-2 w-2 rounded-full bg-gray-900" />
                      </span>
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold text-slate-900">{choice.primary}</span>
                    <span className="mt-0.5 block truncate text-xs leading-relaxed text-slate-500">{choice.detail}</span>
                  </span>
                  <EllipsisVertical size={18} className="mt-1 shrink-0 text-gray-400" />
                </button>
              );
            })}
          </div>
          {lookupError && (
            <p role="status" className="mt-1 text-center text-xs text-amber-700">{lookupError}</p>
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
          className="mt-4 w-full rounded-xl bg-[#4F46E5] px-4 py-3.5 text-base font-semibold text-white shadow-md hover:bg-indigo-700"
        >
          {title.toLocaleLowerCase('vi').includes('lấy') ? 'Xác nhận điểm lấy hàng' : 'Xác nhận điểm đến'}
        </button>
      </section>
    </div>
  );
}
