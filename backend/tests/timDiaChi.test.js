import { describe, expect, it, vi } from 'vitest';
import service from '../services/timDiaChi.js';

const { timDiaChi } = service;

describe('tìm địa chỉ qua Goong', () => {
  it('chưa cấu hình key thì không gọi ra ngoài', async () => {
    const fetchImpl = vi.fn();
    await expect(timDiaChi('100 Quang Trung', { fetchImpl, apiKey: '' })).resolves.toEqual([]);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('đổi kết quả thành địa điểm kèm tọa độ', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ results: [{ formatted_address: '100 Quang Trung, Gò Vấp', geometry: { location: { lat: 10.83, lng: 106.67 } } }] })
    });
    const [place] = await timDiaChi('100 Quang Trung Gò Vấp', { fetchImpl, apiKey: 'k' });
    expect(place).toMatchObject({ position: [10.83, 106.67], primary: '100 Quang Trung', detail: 'Gò Vấp' });
  });

  it('Goong lỗi thì trả rỗng để giao diện dùng cách cũ', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const fetchImpl = vi.fn().mockResolvedValue({ ok: false, status: 403, json: async () => null });
    await expect(timDiaChi('12 Phan Văn Trị', { fetchImpl, apiKey: 'sai' })).resolves.toEqual([]);
    vi.restoreAllMocks();
  });
});
