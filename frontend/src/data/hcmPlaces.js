const SEARCH_EXPANSIONS = [
  [/\bIUH\b/giu, 'Đại học Công nghiệp TP. Hồ Chí Minh Nguyễn Văn Bảo Gò Vấp'],
  [/(^|[\s,])ĐH\s*Công\s*Nghiệp(?=$|[\s,])/giu, '$1Đại học Công nghiệp TP. Hồ Chí Minh'],
  [/(^|[\s,])Đ\.(?=\s|$)/giu, '$1Đường'],
  [/\bHX\b/giu, 'hẻm'],
  [/hẻm\s+xuyệt/giu, 'hẻm']
];

export function normalizeSearchQuery(query) {
  return SEARCH_EXPANSIONS.reduce(
    (normalized, [pattern, replacement]) => normalized.replace(pattern, replacement),
    query.trim().replace(/\s+/g, ' ')
  ).replace(/\s+/g, ' ').trim();
}

export function normalizeForSearch(value) {
  return value
    .toLocaleLowerCase('vi')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export const HCM_PLACES = [
  { id: 'iuh', name: 'Đại học Công nghiệp TP.HCM (IUH)', address: '12 Nguyễn Văn Bảo, Phường 4, Gò Vấp', lat: 10.8220244, lng: 106.6875689, aliases: ['đại học công nghiệp', 'dai hoc cong nghiep', 'dai hoc cong nghiep tp ho chi minh nguyen van bao go vap', 'iuh', '12 nguyen van bao'] },
  { id: 'nga-sau-go-vap', name: 'Ngã Sáu Gò Vấp', address: 'Nguyễn Oanh, Gò Vấp', lat: 10.8274, lng: 106.6797, aliases: ['nga 6 go vap', 'ngã sáu'] },
  { id: 'nguyen-oanh', name: 'Đường Nguyễn Oanh', address: 'Gò Vấp, TP. Hồ Chí Minh', lat: 10.8267546, lng: 106.6798216, aliases: ['nguyen oanh'] },
  { id: 'hem-220-nguyen-oanh', name: 'Hẻm 220 Nguyễn Oanh', address: 'Gò Vấp, TP. Hồ Chí Minh', lat: 10.836313, lng: 106.6769639, aliases: ['220 nguyen oanh', 'hẻm 220', 'hem 220'] },
  { id: 'phan-van-tri', name: 'Đường Phan Văn Trị', address: 'Gò Vấp, TP. Hồ Chí Minh', lat: 10.8295261, lng: 106.6820675, aliases: ['phan van tri', 'pvt'] },
  { id: 'hem-336-phan-van-tri', name: 'Hẻm 336 Phan Văn Trị', address: 'Gò Vấp, TP. Hồ Chí Minh', lat: 10.8194287, lng: 106.6948865, aliases: ['336/130 phan van tri', '336 phan van tri', '336/130'] },
  { id: 'le-thi-hong', name: 'Đường Lê Thị Hồng', address: 'Gò Vấp, TP. Hồ Chí Minh', lat: 10.84118, lng: 106.66528, aliases: ['le thi hong'] },
  { id: 'pham-huy-thong', name: 'Đường Phạm Huy Thông', address: 'Gò Vấp, TP. Hồ Chí Minh', lat: 10.83815, lng: 106.66407, aliases: ['pham huy thong'] },
  { id: 'tran-dai-nghia', name: 'Đại học Trần Đại Nghĩa', address: 'Gò Vấp, TP. Hồ Chí Minh', lat: 10.8392, lng: 106.6658, aliases: ['dai hoc tran dai nghia', 'tran dai nghia'] },
  { id: 'hospital-175', name: 'Bệnh viện Quân y 175', address: '782 Nguyễn Kiệm, Gò Vấp', lat: 10.8187508, lng: 106.680586, aliases: ['175', 'benh vien 175', 'quân y 175'] },
  { id: 'vincom-go-vap', name: 'Vincom Plaza Gò Vấp', address: '12 Phan Văn Trị, Gò Vấp', lat: 10.8269502, lng: 106.6892393, aliases: ['vincom phan van tri', 'vincom go vap'] },
  { id: 'emart-go-vap', name: 'Emart Gò Vấp', address: '366 Phan Văn Trị, Gò Vấp', lat: 10.82658, lng: 106.67081, aliases: ['emart', 'emart go vap'] },
  { id: 'cho-go-vap', name: 'Chợ Gò Vấp', address: 'Thống Nhất, Gò Vấp', lat: 10.83552, lng: 106.66722, aliases: ['cho go vap'] },
  { id: 'binh-loi-bridge', name: 'Cầu Bình Lợi', address: 'Phạm Văn Đồng, TP. Thủ Đức', lat: 10.8273, lng: 106.7122, aliases: ['cau binh loi', 'binh loi bridge'] },
  { id: 'pham-van-dong', name: 'Đường Phạm Văn Đồng', address: 'Gò Vấp, TP. Hồ Chí Minh', lat: 10.8302, lng: 106.6861, aliases: ['pham van dong', 'pvd'] },
  { id: 'hanh-thong-tay', name: 'Chợ Hạnh Thông Tây', address: 'Quang Trung, Gò Vấp', lat: 10.8394, lng: 106.6594, aliases: ['cho hanh thong tay', 'hanh thong tay'] },
  { id: 'quang-trung', name: 'Đường Quang Trung', address: 'Gò Vấp, TP. Hồ Chí Minh', lat: 10.8388, lng: 106.659, aliases: ['quang trung'] },
  { id: 'an-nhon-market', name: 'Chợ An Nhơn', address: 'Lê Đức Thọ, Gò Vấp', lat: 10.849, lng: 106.674, aliases: ['cho an nhon'] },
  { id: 'duong-quang-ham', name: 'Đường Dương Quảng Hàm', address: 'Gò Vấp, TP. Hồ Chí Minh', lat: 10.8331, lng: 106.6785, aliases: ['duong quang ham'] },
  { id: 'le-duc-tho', name: 'Đường Lê Đức Thọ', address: 'Gò Vấp, TP. Hồ Chí Minh', lat: 10.849, lng: 106.6745, aliases: ['le duc tho'] },
  { id: 'thong-nhat', name: 'Đường Thống Nhất', address: 'Gò Vấp, TP. Hồ Chí Minh', lat: 10.8441, lng: 106.6661, aliases: ['thong nhat'] },
  { id: 'nguyen-van-luong', name: 'Đường Nguyễn Văn Lượng', address: 'Gò Vấp, TP. Hồ Chí Minh', lat: 10.8331, lng: 106.6658, aliases: ['nguyen van luong'] },
  { id: 'nguyen-kiem', name: 'Đường Nguyễn Kiệm', address: 'Gò Vấp, TP. Hồ Chí Minh', lat: 10.8178, lng: 106.6787, aliases: ['nguyen kiem'] },
  { id: 'pham-van-chieu', name: 'Đường Phạm Văn Chiêu', address: 'Gò Vấp, TP. Hồ Chí Minh', lat: 10.8508, lng: 106.6645, aliases: ['pham van chieu'] },
  { id: 'huynh-khuong-an', name: 'Đường Huỳnh Khương An', address: 'Gò Vấp, TP. Hồ Chí Minh', lat: 10.8245, lng: 106.682, aliases: ['huynh khuong an'] },
  { id: 'nguyen-thai-son', name: 'Đường Nguyễn Thái Sơn', address: 'Gò Vấp, TP. Hồ Chí Minh', lat: 10.8218, lng: 106.6796, aliases: ['nguyen thai son'] },
  { id: 'phan-huy-ich', name: 'Đường Phan Huy Ích', address: 'Gò Vấp, TP. Hồ Chí Minh', lat: 10.8418, lng: 106.6441, aliases: ['phan huy ich'] },
  { id: 'tan-son', name: 'Đường Tân Sơn', address: 'Gò Vấp, TP. Hồ Chí Minh', lat: 10.8262, lng: 106.655, aliases: ['tan son'] },
  { id: 'le-quang-dinh', name: 'Đường Lê Quang Định', address: 'Bình Thạnh, TP. Hồ Chí Minh', lat: 10.811, lng: 106.6935, aliases: ['le quang dinh'] },
  { id: 'xo-viet-nghe-tinh', name: 'Đường Xô Viết Nghệ Tĩnh', address: 'Bình Thạnh, TP. Hồ Chí Minh', lat: 10.8075, lng: 106.7104, aliases: ['xo viet nghe tinh', 'xvnt'] },
  { id: 'dien-bien-phu', name: 'Đường Điện Biên Phủ', address: 'Bình Thạnh, TP. Hồ Chí Minh', lat: 10.7998, lng: 106.7048, aliases: ['dien bien phu'] },
  { id: 'mien-dong-bus-station', name: 'Bến xe Miền Đông cũ', address: '292 Đinh Bộ Lĩnh, Bình Thạnh', lat: 10.8142, lng: 106.7109, aliases: ['ben xe mien dong', 'ben xe mien dong cu'] },
  { id: 'landmark-81', name: 'Landmark 81', address: 'Vinhomes Central Park, Bình Thạnh', lat: 10.7951, lng: 106.7218, aliases: ['landmark', 'landmark 81'] },
  { id: 'gia-dinh-hospital', name: 'Bệnh viện Nhân dân Gia Định', address: 'Bình Thạnh, TP. Hồ Chí Minh', lat: 10.8034, lng: 106.6967, aliases: ['benh vien gia dinh', 'gia dinh hospital'] },
  { id: 'ba-chieu-market', name: 'Chợ Bà Chiểu', address: 'Bình Thạnh, TP. Hồ Chí Minh', lat: 10.8023, lng: 106.6968, aliases: ['cho ba chieu'] },
  { id: 'hutech', name: 'Đại học HUTECH', address: 'Điện Biên Phủ, Bình Thạnh', lat: 10.8016, lng: 106.7142, aliases: ['hutech'] },
  { id: 'foreign-trade-university', name: 'Đại học Ngoại thương Cơ sở II', address: 'Bình Thạnh, TP. Hồ Chí Minh', lat: 10.8035, lng: 106.7146, aliases: ['ftu', 'ngoai thuong'] },
  { id: 'phan-dang-luu', name: 'Đường Phan Đăng Lưu', address: 'Bình Thạnh, TP. Hồ Chí Minh', lat: 10.8022, lng: 106.6893, aliases: ['phan dang luu'] },
  { id: 'no-trang-long', name: 'Đường Nơ Trang Long', address: 'Bình Thạnh, TP. Hồ Chí Minh', lat: 10.8123, lng: 106.696, aliases: ['no trang long'] },
  { id: 'ung-van-khiem', name: 'Đường Ung Văn Khiêm', address: 'Bình Thạnh, TP. Hồ Chí Minh', lat: 10.8037, lng: 106.7163, aliases: ['ung van khiem'] }
];

export function searchHcmPlaces(query) {
  const rawQuery = normalizeForSearch(query);
  const expandedQuery = normalizeForSearch(normalizeSearchQuery(query));
  if (!rawQuery) return [];
  const terms = [...new Set([rawQuery, expandedQuery])];
  return HCM_PLACES
    .map((place) => {
      const searchable = normalizeForSearch([
        place.name,
        place.address,
        ...(place.aliases || [])
      ].join(' '));
      const score = terms.reduce((best, term) => {
        if (searchable === term) return Math.max(best, 100);
        if (searchable.includes(term)) return Math.max(best, 80);
        const words = term.split(' ').filter(Boolean);
        if (words.length && words.every((word) => searchable.includes(word))) {
          return Math.max(best, 50 + words.length);
        }
        return best;
      }, 0);
      return { place, score };
    })
    .filter(({ score }) => score > 0)
    .sort((left, right) => right.score - left.score)
    .slice(0, 6)
    .map(({ place }) => ({
      id: `offline-${place.id}`,
      primary: place.name,
      detail: place.address,
      address: `${place.name}, ${place.address}`,
      position: [place.lat, place.lng]
    }));
}
