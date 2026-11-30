import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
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
  GOVAP_MAP_CENTER,
  isWithinGovapServiceArea
} from '../../utils/govapMap.js';
import { toMapPosition } from './mapUtils.js';

const NOMINATIM_URL = 'https://nominatim.openstreetmap.org';
const PHOTON_URL = 'https://photon.komoot.io/api/';
const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
const NOMINATIM_MIN_INTERVAL = 1000;
const SEARCH_CENTER = [10.8231, 106.6297];

const SEARCH_EXPANSIONS = [
  [/\bIUH\b/giu, 'Đại học Công nghiệp TP. Hồ Chí Minh Nguyễn Văn Bảo Gò Vấp'],
  [/(^|[\s,])ĐH\s*Công\s*Nghiệp(?=$|[\s,])/giu, '$1Đại học Công nghiệp TP. Hồ Chí Minh'],
  [/(^|[\s,])Đ\.(?=\s|$)/giu, '$1Đường'],
  [/\bHX\b/giu, 'hẻm'],
  [/hẻm\s+xuyệt/giu, 'hẻm']
];

function normalizeSearchQuery(query) {
  return SEARCH_EXPANSIONS.reduce(
    (normalized, [pattern, replacement]) => normalized.replace(pattern, replacement),
    query.trim().replace(/\s+/g, ' ')
  ).replace(/\s+/g, ' ').trim();
}

function getInitialCenter(value) {
  return toMapPosition(value) || GOVAP_MAP_CENTER;
}

function normalizeOsmAddress(data) {
  const address = data.address || {};
  const road = address.road || address.pedestrian || address.residential
    || address.footway || address.path;
  const houseAndStreet = [address.house_number, road].filter(Boolean).join(' ');
  const primary = houseAndStreet || road || data.name || data.display_name?.split(',')[0];
  if (!primary) throw new Error('OpenStreetMap không trả về tên địa chỉ.');
  const locality = [
    address.suburb || address.neighbourhood || address.quarter,
    address.city_district || address.county || address.district,
    address.city || address.town || address.state
  ].filter(Boolean);
  return {
    primary,
    detail: locality.join(', ') || data.display_name?.split(',').slice(1).join(',').trim() || '',
    address: data.display_name || [primary, ...locality].join(', ')
  };
}

function getReverseGeocodeUrl(position) {
  const query = new URLSearchParams({
    format: 'jsonv2',
    lat: String(position[0]),
    lon: String(position[1]),
    zoom: '18',
    addressdetails: '1'
  });
  return `${NOMINATIM_URL}/reverse?${query}`;
}

async function fetchNominatim(url, nextRequestAt, signal) {
  await waitForNominatimSlot(nextRequestAt, signal);
  if (signal.aborted) throw new DOMException('The request was aborted.', 'AbortError');
  return fetchJson(url, signal, 5000);
}

function getOverpassUrl(position) {
  const [lat, lng] = position;
  const query = `[out:json][timeout:12];(node(around:80,${lat},${lng})[name];node(around:80,${lat},${lng})["addr:housenumber"];way(around:80,${lat},${lng})[name];way(around:80,${lat},${lng})["addr:housenumber"];);out center 20;`;
  return `${OVERPASS_URL}?${new URLSearchParams({ data: query })}`;
}

function getElementPosition(element) {
  if (Number.isFinite(element.lat) && Number.isFinite(element.lon)) {
    return [element.lat, element.lon];
  }
  if (Number.isFinite(element.center?.lat) && Number.isFinite(element.center?.lon)) {
    return [element.center.lat, element.center.lon];
  }
  return null;
}

function distanceInMeters(from, to) {
  const radians = (degrees) => degrees * Math.PI / 180;
  const [lat1, lon1] = from.map(radians);
  const [lat2, lon2] = to.map(radians);
  const a = Math.sin((lat2 - lat1) / 2) ** 2
    + Math.cos(lat1) * Math.cos(lat2) * Math.sin((lon2 - lon1) / 2) ** 2;
  return Math.round(6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function normalizeOverpassPlaces(data, center, primaryAddress) {
  const seen = new Set([primaryAddress.trim().toLocaleLowerCase('vi')]);
  return (data.elements || [])
    .map((element) => {
      const tags = element.tags || {};
      const position = getElementPosition(element);
      if (!position) return null;
      const street = tags['addr:street'] || tags['addr:place'];
      const houseNumber = tags['addr:housenumber'];
      const primary = tags.name || [houseNumber, street].filter(Boolean).join(' ');
      if (!primary) return null;
      const normalizedPrimary = primary.trim().toLocaleLowerCase('vi');
      if (seen.has(normalizedPrimary)) return null;
      seen.add(normalizedPrimary);
      const details = [houseNumber && !tags.name ? null : street, tags['addr:suburb']]
        .filter(Boolean);
      const distance = distanceInMeters(center, position);
      return {
        id: `osm-${element.type}-${element.id}`,
        primary,
        detail: details.join(', ') || `Địa điểm lân cận · ${distance} m`,
        address: [primary, ...details].join(', '),
        position,
        distance
      };
    })
    .filter(Boolean)
    .sort((left, right) => left.distance - right.distance)
    .slice(0, 2);
}

function normalizePhotonNearbyPlaces(data, center, primaryAddress) {
  const primaryKey = primaryAddress.trim().toLocaleLowerCase('vi');
  return (data.features || [])
    .map((feature, index) => {
      const [lng, lat] = feature?.geometry?.coordinates || [];
      const position = toMapPosition([lat, lng]);
      const properties = feature?.properties || {};
      if (!position) return null;
      const primary = properties.name
        || [properties.housenumber, properties.street].filter(Boolean).join(' ');
      if (!primary || primary.trim().toLocaleLowerCase('vi') === primaryKey) return null;
      const distance = distanceInMeters(center, position);
      if (distance > 80) return null;
      const detail = [
        properties.housenumber && properties.name ? properties.housenumber : null,
        properties.street,
        properties.district,
        properties.city
      ].filter(Boolean).filter((value, valueIndex, values) => values.indexOf(value) === valueIndex).join(', ');
      return {
        id: `photon-nearby-${properties.osm_type || 'place'}-${properties.osm_id || index}`,
        primary,
        detail: detail || `Địa điểm lân cận · ${distance} m`,
        address: [primary, detail].filter(Boolean).join(', '),
        position,
        distance
      };
    })
    .filter(Boolean)
    .sort((left, right) => left.distance - right.distance);
}

function mergeNearbyPlaces(...placeGroups) {
  const seen = new Set();
  return placeGroups.flat().filter((place) => {
    const key = place.primary.trim().toLocaleLowerCase('vi');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).sort((left, right) => left.distance - right.distance).slice(0, 2);
}

function toNominatimSearchPlace(result, index) {
  const position = toMapPosition([result?.lat, result?.lon]);
  if (!position || !result.display_name) return null;
  const address = result.address || {};
  const primary = result.name
    || [address.house_number, address.road].filter(Boolean).join(' ')
    || result.display_name.split(',')[0];
  return {
    id: `nominatim-${result.place_id || index}`,
    position,
    primary,
    detail: result.display_name,
    address: result.display_name
  };
}

function toPhotonSearchPlace(feature, index) {
  const [lng, lat] = feature?.geometry?.coordinates || [];
  const position = toMapPosition([lat, lng]);
  const properties = feature?.properties || {};
  if (!position) return null;
  const primary = properties.name
    || [properties.housenumber, properties.street].filter(Boolean).join(' ');
  if (!primary) return null;
  const detail = [
    properties.housenumber && properties.name ? properties.housenumber : null,
    properties.street,
    properties.district,
    properties.city,
    properties.state
  ].filter(Boolean).filter((value, valueIndex, values) => values.indexOf(value) === valueIndex).join(', ');
  return {
    id: `photon-${properties.osm_type || 'place'}-${properties.osm_id || index}`,
    position,
    primary,
    detail: detail || [properties.postcode, properties.country].filter(Boolean).join(', '),
    address: [primary, detail].filter(Boolean).join(', ')
  };
}

function mergeSearchPlaces(photonFeatures, nominatimResults) {
  const candidates = [
    ...photonFeatures.map(toPhotonSearchPlace),
    ...nominatimResults.map(toNominatimSearchPlace)
  ].filter(Boolean);
  const seen = new Set();
  return candidates.filter((place) => {
    const key = `${place.primary.trim().toLocaleLowerCase('vi')}:${place.position.map((value) => value.toFixed(4)).join(',')}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 6);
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

async function fetchJson(url, signal, timeoutMs = 5000) {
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
  const [reverseAddress, setReverseAddress] = useState({ primary: '', detail: '', address: '' });
  const [nearbyPlaces, setNearbyPlaces] = useState([]);
  const [selectedChoice, setSelectedChoice] = useState('address');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [isSearchLoading, setIsSearchLoading] = useState(false);
  const [isReverseLoading, setIsReverseLoading] = useState(true);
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
    && searchQuery.trim().length < 2;
  const choices = useMemo(() => {
    const suggestions = [];
    if (reverseAddress.primary) {
      suggestions.push({
        id: 'address',
        primary: reverseAddress.primary,
        detail: reverseAddress.detail,
        address: reverseAddress.address
      });
    }
    return [...suggestions, ...nearbyPlaces].slice(0, 3);
  }, [nearbyPlaces, reverseAddress]);
  const selectedAddress = choices.find((choice) => choice.id === selectedChoice)?.address
    || reverseAddress.address
    || '';

  const handleCenterChange = useCallback(({ lat, lng }) => {
    const position = toMapPosition([lat, lng]);
    if (!position) return;
    if (centerRef.current[0] === position[0] && centerRef.current[1] === position[1]) return;
    centerRef.current = position;
    setCenter(position);
    setReverseAddress({ primary: '', detail: '', address: '' });
    setNearbyPlaces([]);
    setIsReverseLoading(true);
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
    const delay = isInitialReverseLookup.current ? 0 : 500;
    isInitialReverseLookup.current = false;
    const timeoutId = window.setTimeout(() => {
      setLookupError('');
      setIsReverseLoading(true);
      Promise.allSettled([
        fetchNominatim(getReverseGeocodeUrl(center), nextNominatimRequestAt, controller.signal)
          .then(normalizeOsmAddress),
        fetchJson(getOverpassUrl(center), controller.signal, 9000),
        fetchJson(`${PHOTON_URL}reverse?${new URLSearchParams({
          lat: String(center[0]),
          lon: String(center[1]),
          limit: '6'
        })}`, controller.signal, 5000)
      ]).then(([addressResult, nearbyResult, photonNearbyResult]) => {
        if (controller.signal.aborted) return;
        const address = addressResult.status === 'fulfilled'
          ? addressResult.value
          : { primary: '', detail: '', address: '' };
        const overpassPlaces = nearbyResult.status === 'fulfilled'
          ? normalizeOverpassPlaces(nearbyResult.value, center, address.primary)
          : [];
        const photonPlaces = photonNearbyResult.status === 'fulfilled'
          ? normalizePhotonNearbyPlaces(photonNearbyResult.value, center, address.primary)
          : [];
        const nearby = mergeNearbyPlaces(overpassPlaces, photonPlaces);
        setReverseAddress(address);
        setNearbyPlaces(nearby);
        setSelectedChoice(address.primary ? 'address' : nearby[0]?.id || 'address');
        setIsReverseLoading(false);

        if (!address.primary && !nearby.length) {
          setLookupError('Không thể tải địa chỉ và địa điểm lân cận. Vui lòng thử lại.');
        } else if (!address.primary) {
          setLookupError('Không lấy được số nhà hoặc tên đường tại vị trí ghim.');
        } else if (nearby.length < 2) {
          setLookupError('Không tìm thấy đủ địa điểm có tên trong bán kính 80 m.');
        }
      });
    }, delay);
    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [center]);

  useEffect(() => {
    const queryText = normalizeSearchQuery(searchQuery);
    if (!searchOpen || searchQuery.trim().length < 2) {
      return undefined;
    }

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => {
      const photonQuery = new URLSearchParams({
        q: queryText,
        lat: String(SEARCH_CENTER[0]),
        lon: String(SEARCH_CENTER[1]),
        limit: '6'
      });
      const nominatimQuery = new URLSearchParams({
        q: queryText,
        format: 'jsonv2',
        countrycodes: 'vn',
        addressdetails: '1',
        limit: '6'
      });
      Promise.allSettled([
        fetchJson(`${PHOTON_URL}?${photonQuery}`, controller.signal),
        fetchNominatim(`${NOMINATIM_URL}/search?${nominatimQuery}`, nextNominatimRequestAt, controller.signal)
      ]).then(([photonResult, nominatimResult]) => {
        if (controller.signal.aborted) return;
        const photonFeatures = photonResult.status === 'fulfilled'
          ? photonResult.value.features || []
          : [];
        const nominatimResults = nominatimResult.status === 'fulfilled'
          ? nominatimResult.value
          : [];
        const results = mergeSearchPlaces(photonFeatures, nominatimResults);
        setSearchResults(results);
        setIsSearchLoading(false);
        if (photonResult.status === 'rejected' && nominatimResult.status === 'rejected') {
          setLookupError('Không thể kết nối dịch vụ tìm kiếm địa chỉ.');
        } else {
          setLookupError('');
        }
      });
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
    onConfirm({
      lat: center[0],
      lng: center[1],
      address: selectedAddress || `${center[0].toFixed(6)}, ${center[1].toFixed(6)}`
    });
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
                setIsSearchLoading(query.length >= 2);
                setLookupError('');
              }}
              placeholder="Tìm đường, địa điểm..."
              className="min-w-0 flex-1 border-0 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:ring-0"
            />
          </label>
        )}

        <div className="-mx-4 min-h-0 flex-1 overflow-y-auto overscroll-contain sm:-mx-6">
          {isShortSearch && (
            <p role="status" className="px-4 py-3 text-center text-sm font-medium text-slate-500">
              Nhập ít nhất 2 ký tự để tìm địa chỉ.
            </p>
          )}
          {searchOpen && searchQuery.trim().length >= 2 && (
            <p role={lookupError ? 'alert' : 'status'} className="px-4 py-2 text-center text-sm font-medium text-slate-500">
              {lookupError || (isSearchLoading
                ? 'Đang tìm địa chỉ...'
                : searchResults.length
                  ? 'Chọn kết quả tìm kiếm hoặc một gợi ý bên dưới.'
                  : 'Không tìm thấy địa chỉ phù hợp.')}
            </p>
          )}
          <div>
            {searchResults.map((place) => (
              <button
                type="button"
                key={place.id}
                onClick={() => selectSearchResult(place)}
                className="flex w-full items-center gap-3 border-t border-gray-100 bg-white px-4 py-3 text-left transition-colors hover:bg-gray-50"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center text-[#4F46E5]">
                  <MapPin size={20} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold text-gray-900">{place.primary}</span>
                  <span className="mt-0.5 block truncate text-xs text-gray-500">{place.detail}</span>
                </span>
                <EllipsisVertical size={19} className="shrink-0 text-gray-400" />
              </button>
            ))}
            {choices.map((choice) => {
              const isSelected = selectedChoice === choice.id;
              return (
                <button
                  type="button"
                  key={choice.id}
                  onClick={() => {
                    setSelectedChoice(choice.id);
                    if (choice.position) setFlyToPosition(choice.position);
                  }}
                  className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors ${isSelected ? 'bg-[#EEF2FF]' : 'border-t border-gray-100 bg-white hover:bg-gray-50'}`}
                  aria-pressed={isSelected}
                >
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center ${isSelected ? 'text-[#4F46E5]' : 'text-gray-800'}`}>
                    {isSelected ? (
                      <MapPin size={22} fill="currentColor" />
                    ) : (
                      <span className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-gray-800">
                        <span className="h-2 w-2 rounded-full bg-gray-900" />
                      </span>
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold text-gray-900">{choice.primary}</span>
                    {choice.detail && (
                      <span className="mt-0.5 block truncate text-xs text-gray-500">{choice.detail}</span>
                    )}
                  </span>
                  <EllipsisVertical size={19} className="shrink-0 text-gray-400" />
                </button>
              );
            })}
          </div>
          {isReverseLoading && choices.length === 0 && (
            <p role="status" className="px-4 py-4 text-center text-sm text-gray-500">
              Đang tìm địa chỉ và địa điểm lân cận...
            </p>
          )}
          {!isReverseLoading && choices.length === 0 && !lookupError && (
            <p role="status" className="px-4 py-4 text-center text-sm text-gray-500">
              Chưa có tên địa chỉ hoặc địa điểm lân cận từ bản đồ.
            </p>
          )}
          {lookupError && (
            <p role="status" className="px-4 py-2 text-center text-xs text-amber-700">{lookupError}</p>
          )}
          {!isWithinServiceArea && (
            <p role="status" className="px-4 py-2 text-center text-xs font-semibold text-rose-700">
              Chỉ nhận điểm trong khu vực phục vụ Gò Vấp.
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={confirmLocation}
          className="mt-4 w-full rounded-xl bg-[#4F46E5] px-4 py-3.5 text-base font-bold text-white shadow-md hover:bg-indigo-700"
        >
          Xác nhận điểm đến
        </button>
      </section>
    </div>
  );
}
