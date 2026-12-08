'use strict';

// Tìm địa chỉ có số nhà qua Goong, không có thì qua TomTom. Chưa có key hoặc dịch vụ lỗi
// thì trả mảng rỗng, giao diện tự dùng dữ liệu bản đồ mở như cũ.
const cache = new Map();
// Ưu tiên kết quả quanh Gò Vấp.
const TAM_GO_VAP = { lat: '10.8387', lon: '106.6653' };

async function timDiaChi(query, {
  fetchImpl = fetch, apiKey = process.env.GOONG_API_KEY, tomtomKey = process.env.TOMTOM_API_KEY
} = {}) {
  const text = String(query || '').trim().slice(0, 200);
  const goong = apiKey?.trim();
  const tomtom = tomtomKey?.trim();
  if ((!goong && !tomtom) || text.length < 4) return [];
  const cacheKey = text.toLowerCase();
  if (cache.has(cacheKey)) return cache.get(cacheKey);

  let places = goong ? await timQuaGoong(text, goong, fetchImpl) : null;
  // TomTom chỉ hơn bản đồ mở khi tra theo số nhà, nên không có chữ số thì không gọi.
  if (!places?.length && tomtom && /\d/.test(text)) places = await timQuaTomTom(text, tomtom, fetchImpl);
  if (!places) return [];
  if (cache.size >= 500) cache.clear();
  cache.set(cacheKey, places);
  return places;
}

const chuanSoNha = (value) => String(value || '').replace(/\s/g, '').toLowerCase();

async function timQuaTomTom(text, key, fetchImpl) {
  try {
    const params = new URLSearchParams({ key, countrySet: 'VN', language: 'vi-VN', limit: '20', ...TAM_GO_VAP });
    const url = `https://api.tomtom.com/search/2/geocode/${encodeURIComponent(text)}.json?${params}`;
    const response = await fetchImpl(url, { signal: AbortSignal.timeout(4000) });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      console.error('TomTom tìm địa chỉ trả lỗi:', response.status);
      return null;
    }
    // TomTom hay trả cả số hẻm chứa con số đã gõ (gõ 100 ra 407/100/21), nên chỉ giữ đúng số nhà.
    const soDaGo = chuanSoNha(text.match(/\d+[a-z]?(?:\/\d+[a-z]?)*/i)[0]);
    const places = (data?.results || []).flatMap((item, index) => {
      // Chỉ lấy kết quả tới số nhà; kết quả cấp đường hay phường để bản đồ mở lo.
      if (!['Point Address', 'Address Range'].includes(item?.type)) return [];
      const lat = Number(item.position?.lat);
      const lng = Number(item.position?.lon);
      const address = String(item.address?.freeformAddress || '').trim();
      if (!address || !Number.isFinite(lat) || !Number.isFinite(lng)) return [];
      // Bỏ mã bưu chính và tên thành phố bị lặp.
      const parts = [...new Set(address.split(',').map((part) => part.trim()).filter((part) => !/^\d{5,6}$/.test(part)))];
      const soNha = item.address?.streetNumber || parts[0].replace(/^Số\s+/i, '');
      if (chuanSoNha(soNha) !== soDaGo) return [];
      const [primary, ...rest] = parts;
      const detail = [rest.join(', '), item.type === 'Address Range' ? 'vị trí ước lượng' : ''].filter(Boolean).join(' · ');
      return [{ id: `tomtom-${index}-${lat},${lng}`, position: [lat, lng], primary, detail, address: parts.join(', ') }];
    });
    // Nhà mặt đường đứng trước nhà trong hẻm.
    return places.sort((a, b) => /Hẻm/i.test(a.detail) - /Hẻm/i.test(b.detail)).slice(0, 5);
  } catch (error) {
    console.error('Không kết nối được TomTom:', error.name);
    return null;
  }
}

// Trả null khi lỗi để không lưu kết quả lỗi vào bộ nhớ đệm.
async function timQuaGoong(text, key, fetchImpl) {
  try {
    const url = `https://rsapi.goong.io/Geocode?${new URLSearchParams({ address: text, api_key: key })}`;
    const response = await fetchImpl(url, { signal: AbortSignal.timeout(4000) });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      console.error('Goong trả lỗi:', response.status, data?.error?.code || 'không rõ');
      return null;
    }
    return (data?.results || []).slice(0, 5).flatMap((item, index) => {
      const lat = Number(item?.geometry?.location?.lat);
      const lng = Number(item?.geometry?.location?.lng);
      const address = String(item?.formatted_address || '').trim();
      if (!address || !Number.isFinite(lat) || !Number.isFinite(lng)) return [];
      const [primary, ...rest] = address.split(',').map((part) => part.trim());
      return [{ id: `goong-${index}-${lat},${lng}`, position: [lat, lng], primary, detail: rest.join(', '), address }];
    });
  } catch (error) {
    console.error('Không kết nối được Goong:', error.name);
    return null;
  }
}

module.exports = { timDiaChi };
