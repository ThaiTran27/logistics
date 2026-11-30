import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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

const BIG_DATA_CLOUD_URL = 'https://api.bigdatacloud.net/data/reverse-geocode-client';
const NOMINATIM_URL = 'https://nominatim.openstreetmap.org';
const NOMINATIM_MIN_INTERVAL = 1000;

function getInitialCenter(value) {
  return toMapPosition(value) || GOVAP_MAP_CENTER;
}

function getCoordinateText(position) {
  return `${position[0].toFixed(6)}, ${position[1].toFixed(6)}`;
}

function getLocality(addressDetails, bigDataDetails) {
  const address = addressDetails?.address || {};
  return address.neighbourhood
    || address.suburb
    || address.city_district
    || address.city
    || bigDataDetails?.locality
    || bigDataDetails?.city
    || bigDataDetails?.principalSubdivision
    || 'Khu vực Gò Vấp';
}

function getStreet(addressDetails, bigDataDetails) {
  const address = addressDetails?.address || {};
  const road = address.road || address.pedestrian || address.residential || address.footway;
  return [address.house_number, road].filter(Boolean).join(' ')
    || road
    || bigDataDetails?.locality
    || 'Địa chỉ tại tâm ghim';
}

function getDetailedAddress(addressDetails, bigDataDetails, fallbackAddress, position) {
  const fallbackParts = addressDetails
    ? [getStreet(addressDetails, bigDataDetails), getLocality(addressDetails, bigDataDetails)]
    : [
      bigDataDetails?.locality,
      bigDataDetails?.principalSubdivision,
      bigDataDetails?.city
    ];
  return addressDetails?.display_name
    || fallbackAddress
    || fallbackParts.filter(Boolean).join(', ')
    || `Vị trí ghim (${getCoordinateText(position)})`;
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

async function fetchNominatim(url, nextRequestAt, signal) {
  await waitForNominatimSlot(nextRequestAt, signal);
  if (signal.aborted) throw new DOMException('The request was aborted.', 'AbortError');
  return fetchJson(url, signal);
}

function getNominatimAddressUrl(position) {
  const query = new URLSearchParams({
    format: 'jsonv2',
    lat: String(position[0]),
    lon: String(position[1]),
    zoom: '18',
    addressdetails: '1'
  });
  return `${NOMINATIM_URL}/reverse?${query}`;
}

function toSearchPlace(result, index) {
  const position = toMapPosition([result?.lat, result?.lon]);
  if (!position) return null;
  const address = result.display_name
    || `Vị trí ghim (${getCoordinateText(position)})`;
  return {
    id: `${result.place_id || 'nominatim'}-${index}`,
    position,
    primary: address.split(',')[0],
    detail: address,
    address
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
  const [addressDetails, setAddressDetails] = useState(null);
  const [bigDataDetails, setBigDataDetails] = useState(null);
  const [selectedChoice, setSelectedChoice] = useState('address');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [isSearchLoading, setIsSearchLoading] = useState(false);
  const [isMapMoving, setIsMapMoving] = useState(false);
  const [isLookupLoading, setIsLookupLoading] = useState(true);
  const [lookupError, setLookupError] = useState('');
  const nextNominatimRequestAt = useRef(0);
  const isInitialLookup = useRef(true);
  const centerRef = useRef(initialCenter);
  const searchInputRef = useRef(null);
  const isWithinServiceArea = isWithinGovapServiceArea(center[0], center[1]);
  const modalTitle = `Chọn ${title.toLocaleLowerCase('vi')}`;
  const isShortSearch = searchOpen && searchQuery.trim().length > 0
    && searchQuery.trim().length < 3;
  const coordinateText = getCoordinateText(center);
  const detailedAddress = getDetailedAddress(
    addressDetails,
    bigDataDetails,
    fallbackAddress,
    center
  );
  const locality = getLocality(addressDetails, bigDataDetails);
  const street = getStreet(addressDetails, bigDataDetails);
  const choices = useMemo(() => ([
    {
      id: 'address',
      primary: detailedAddress,
      detail: [street, locality].filter(Boolean).join(', '),
      address: detailedAddress
    },
    {
      id: 'area',
      primary: street,
      detail: `Tên đường / Phường · ${locality}`,
      address: [street, locality].filter(Boolean).join(', ')
    },
    {
      id: 'coordinates',
      primary: 'Tọa độ GPS chính xác',
      detail: coordinateText,
      address: `Tọa độ GPS: ${coordinateText}`
    }
  ]), [coordinateText, detailedAddress, locality, street]);
  const selectedAddress = choices.find((choice) => choice.id === selectedChoice)?.address
    || choices[0].address;

  const handleCenterChange = useCallback(({ lat, lng }) => {
    const position = toMapPosition([lat, lng]);
    if (!position) return;
    if (Math.abs(centerRef.current[0] - position[0]) < 1e-6
      && Math.abs(centerRef.current[1] - position[1]) < 1e-6) return;
    centerRef.current = position;
    setCenter(position);
    setAddressDetails(null);
    setBigDataDetails(null);
    setFallbackAddress('');
    setSelectedChoice('address');
    setSearchResults([]);
    setIsLookupLoading(true);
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
    const delay = isInitialLookup.current ? 0 : 400;
    isInitialLookup.current = false;
    const timeoutId = window.setTimeout(() => {
      setIsLookupLoading(true);
      setLookupError('');
      const coordinateQuery = new URLSearchParams({
        latitude: String(center[0]),
        longitude: String(center[1]),
        localityLanguage: 'vi'
      });
      const lookups = [
        fetchJson(`${BIG_DATA_CLOUD_URL}?${coordinateQuery}`, controller.signal)
          .then((result) => {
            if (!controller.signal.aborted) setBigDataDetails(result);
          }),
        fetchNominatim(
          getNominatimAddressUrl(center),
          nextNominatimRequestAt,
          controller.signal
        ).then((result) => {
          if (!controller.signal.aborted) setAddressDetails(result);
        })
      ];
      Promise.allSettled(lookups).then((results) => {
        if (controller.signal.aborted) return;
        setIsLookupLoading(false);
        if (results.every((result) => result.status === 'rejected')) {
          setLookupError('Không lấy được địa chỉ; bạn vẫn có thể xác nhận bằng tọa độ GPS.');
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
        centerRef.current = position;
        setCenter(position);
        setAddressDetails(null);
        setBigDataDetails(null);
        setFallbackAddress('');
        setSelectedChoice('address');
        setSearchResults([]);
        setIsLookupLoading(true);
      },
      (error) => setLookupError(error.message || 'Không thể lấy vị trí GPS.'),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 }
    );
  };

  const selectSearchResult = (place) => {
    centerRef.current = place.position;
    setCenter(place.position);
    setFallbackAddress(place.address);
    setSelectedChoice('address');
    setAddressDetails(null);
    setBigDataDetails(null);
    setIsLookupLoading(true);
    setSearchOpen(false);
    setSearchQuery('');
    setSearchResults([]);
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
              {selectedAddress}
            </p>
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
                setSearchResults([]);
                setIsSearchLoading(query.length >= 3);
              }}
              placeholder="Tìm đường, địa điểm..."
              className="min-w-0 flex-1 border-0 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:ring-0"
            />
          </label>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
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
              </button>
            ))}
            {choices.map((choice) => {
              const isSelected = selectedChoice === choice.id;
              return (
                <button
                  type="button"
                  key={choice.id}
                  onClick={() => setSelectedChoice(choice.id)}
                  className={`flex w-full items-start gap-3 rounded-2xl p-3 text-left transition-colors ${isSelected ? 'bg-indigo-50' : 'bg-white hover:bg-slate-50'}`}
                  aria-pressed={isSelected}
                >
                  <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${isSelected ? 'bg-indigo-100 text-indigo-600' : 'bg-slate-100 text-slate-700'}`}>
                    {isSelected ? <MapPin size={18} fill="currentColor" /> : <Circle size={11} fill="currentColor" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold text-slate-900">{choice.primary}</span>
                    <span className="mt-0.5 line-clamp-2 block text-xs leading-relaxed text-slate-500">{choice.detail}</span>
                  </span>
                  {isSelected && <Check size={17} className="mt-1 shrink-0 text-indigo-600" />}
                </button>
              );
            })}
          </div>
          {isLookupLoading && !searchOpen && (
            <p role="status" className="py-1 text-center text-xs text-slate-400">
              Đang cập nhật địa chỉ...
            </p>
          )}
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
          className="mt-3 w-full rounded-xl bg-indigo-600 px-4 py-3.5 text-sm font-black text-white shadow-md shadow-indigo-600/20 hover:bg-indigo-700"
        >
          Xác nhận điểm đến
        </button>
      </section>
    </div>
  );
}
