'use strict';

// Tìm địa chỉ có số nhà qua Goong. Chưa có GOONG_API_KEY hoặc Goong lỗi thì trả mảng rỗng,
// giao diện tự dùng dữ liệu bản đồ mở như cũ.
const cache = new Map();

async function timDiaChi(query, { fetchImpl = fetch, apiKey = process.env.GOONG_API_KEY } = {}) {
  const text = String(query || '').trim().slice(0, 200);
  const key = apiKey?.trim();
  if (!key || text.length < 4) return [];
  const cacheKey = text.toLowerCase();
  if (cache.has(cacheKey)) return cache.get(cacheKey);

  try {
    const url = `https://rsapi.goong.io/Geocode?${new URLSearchParams({ address: text, api_key: key })}`;
    const response = await fetchImpl(url, { signal: AbortSignal.timeout(4000) });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      console.error('Goong trả lỗi:', response.status, data?.error?.code || 'không rõ');
      return [];
    }
    const places = (data?.results || []).slice(0, 5).flatMap((item, index) => {
      const lat = Number(item?.geometry?.location?.lat);
      const lng = Number(item?.geometry?.location?.lng);
      const address = String(item?.formatted_address || '').trim();
      if (!address || !Number.isFinite(lat) || !Number.isFinite(lng)) return [];
      const [primary, ...rest] = address.split(',').map((part) => part.trim());
      return [{ id: `goong-${index}-${lat},${lng}`, position: [lat, lng], primary, detail: rest.join(', '), address }];
    });
    if (cache.size >= 500) cache.clear();
    cache.set(cacheKey, places);
    return places;
  } catch (error) {
    console.error('Không kết nối được Goong:', error.name);
    return [];
  }
}

module.exports = { timDiaChi };
