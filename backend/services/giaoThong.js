'use strict';

// Giao thông từ TomTom: tốc độ tại đoạn đường cạnh các điểm sắp tới và sự cố trong khu vực.
const cache = new Map();
const HAN_NHO = 2 * 60 * 1000;
// minLon,minLat,maxLon,maxLat quanh Gò Vấp.
const VUNG = '106.63,10.80,106.71,10.87';
const LOAI_SU_CO = {
  1: 'tai nạn', 2: 'sương mù', 3: 'đường nguy hiểm', 4: 'mưa', 5: 'đóng băng', 6: 'kẹt xe',
  7: 'đóng làn', 8: 'cấm đường', 9: 'công trình đang thi công', 10: 'gió mạnh', 11: 'ngập nước', 14: 'xe hỏng'
};

function mucDo(speed, freeFlow, closed) {
  if (closed) return 'đường đang đóng';
  const tyLe = speed / freeFlow;
  if (tyLe >= 0.8) return 'thông thoáng';
  return tyLe >= 0.5 ? 'hơi đông' : 'đang chậm nhiều';
}

async function goi(url, fetchImpl) {
  const cached = cache.get(url);
  if (cached && Date.now() - cached.time < HAN_NHO) return cached.data;
  try {
    const response = await fetchImpl(url, { signal: AbortSignal.timeout(4000) });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data) {
      console.error('TomTom giao thông trả lỗi:', response.status);
      return null;
    }
    if (cache.size >= 500) cache.clear();
    cache.set(url, { time: Date.now(), data });
    return data;
  } catch (error) {
    console.error('Không kết nối được TomTom:', error.name);
    return null;
  }
}

async function layGiaoThong(stops = [], { fetchImpl = fetch, apiKey = process.env.TOMTOM_API_KEY } = {}) {
  const key = apiKey?.trim();
  if (!key) return { co_du_lieu: false, ly_do: 'Hệ thống chưa cấu hình nguồn dữ liệu giao thông.' };

  // Chỉ xét 3 điểm đầu để tiết kiệm hạn mức.
  const sapToi = stops.slice(0, 3).filter((stop) => Number(stop.lat) && Number(stop.lng));
  const diem = await Promise.all(sapToi.map(async (stop, index) => {
    const params = new URLSearchParams({ key, point: `${Number(stop.lat)},${Number(stop.lng)}`, unit: 'kmph' });
    const data = await goi(`https://api.tomtom.com/traffic/services/4/flowSegmentData/absolute/16/json?${params}`, fetchImpl);
    const flow = data?.flowSegmentData;
    const speed = Number(flow?.currentSpeed);
    const freeFlow = Number(flow?.freeFlowSpeed);
    const coSoLieu = Number.isFinite(speed) && freeFlow > 0;
    return {
      thu_tu: index + 1,
      dia_chi: stop.address,
      tinh_trang: coSoLieu ? mucDo(speed, freeFlow, flow.roadClosure) : 'không có số liệu',
      ...(coSoLieu && { toc_do_hien_tai_kmh: speed, toc_do_luc_vang_kmh: freeFlow })
    };
  }));

  const params = new URLSearchParams({
    key,
    bbox: VUNG,
    fields: '{incidents{properties{iconCategory,from,to,delay,events{description}}}}',
    language: 'en-GB',
    timeValidityFilter: 'present'
  });
  const data = await goi(`https://api.tomtom.com/traffic/services/5/incidentDetails?${params}`, fetchImpl);
  const suCo = data && (data.incidents || [])
    .map(({ properties = {} }) => ({
      loai: LOAI_SU_CO[properties.iconCategory] || 'sự cố khác',
      tu: properties.from,
      den: properties.to,
      cham_them_phut: Math.round(Number(properties.delay || 0) / 60),
      mo_ta: properties.events?.[0]?.description
    }))
    .sort((a, b) => b.cham_them_phut - a.cham_them_phut)
    .slice(0, 8);

  return {
    co_du_lieu: Boolean(suCo) || diem.some((item) => item.toc_do_hien_tai_kmh !== undefined),
    nguon: 'TomTom',
    luc: new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' }).format(new Date()),
    cac_diem_sap_toi: diem,
    su_co_khu_vuc: suCo || 'không lấy được danh sách sự cố',
    ghi_chu: 'Tốc độ đo tại đoạn đường cạnh điểm đến, không phải toàn bộ quãng đường.'
  };
}

module.exports = { layGiaoThong };
