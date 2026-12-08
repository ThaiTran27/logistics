import { describe, expect, it, vi } from 'vitest';
import service from '../services/giaoThong.js';

const { layGiaoThong } = service;
const traVe = (body) => ({ ok: true, json: async () => body });

describe('giao thông cho tài xế', () => {
  it('chưa cấu hình key thì báo không có dữ liệu, không gọi ra ngoài', async () => {
    const fetchImpl = vi.fn();
    await expect(layGiaoThong([], { fetchImpl, apiKey: '' })).resolves.toMatchObject({ co_du_lieu: false });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('đổi tốc độ và sự cố thành tiếng Việt', async () => {
    const fetchImpl = vi.fn(async (url) => traVe(url.includes('flowSegmentData')
      ? { flowSegmentData: { currentSpeed: 10, freeFlowSpeed: 40, roadClosure: false } }
      : { incidents: [{ properties: { iconCategory: 6, from: 'Quang Trung', to: 'Phan Văn Trị', delay: 300 } }] }));
    const data = await layGiaoThong([{ lat: 10.84, lng: 106.66, address: '100 Quang Trung' }], { fetchImpl, apiKey: 'k1' });
    expect(data.cac_diem_sap_toi[0]).toMatchObject({ tinh_trang: 'đang chậm nhiều', toc_do_hien_tai_kmh: 10 });
    expect(data.su_co_khu_vuc[0]).toMatchObject({ loai: 'kẹt xe', cham_them_phut: 5 });
  });

  it('TomTom lỗi thì không bịa là đường thông', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const fetchImpl = vi.fn().mockResolvedValue({ ok: false, status: 403, json: async () => null });
    const data = await layGiaoThong([{ lat: 10.85, lng: 106.67 }], { fetchImpl, apiKey: 'sai' });
    expect(data.co_du_lieu).toBe(false);
    expect(data.cac_diem_sap_toi[0].tinh_trang).toBe('không có số liệu');
    vi.restoreAllMocks();
  });
});
