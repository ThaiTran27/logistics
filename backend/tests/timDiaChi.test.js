import { describe, expect, it, vi } from 'vitest';
import service from '../services/timDiaChi.js';

const { timDiaChi } = service;

describe('tìm địa chỉ qua Goong', () => {
  it('TomTom chỉ lấy kết quả tới số nhà', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ results: [
        { type: 'Street', position: { lat: 10.8, lon: 106.6 }, address: { freeformAddress: 'Lê Đức Thọ' } },
        { type: 'Point Address', position: { lat: 10.9, lon: 106.7 }, address: { freeformAddress: 'Số 472/25, Hẻm 444 Lê Đức Thọ' } },
        { type: 'Point Address', position: { lat: 10.84, lon: 106.66 }, address: { streetNumber: '25', freeformAddress: '25 Lê Đức Thọ, Gò Vấp' } }
      ] })
    });
    const places = await timDiaChi('25 Lê Đức Thọ', { fetchImpl, apiKey: '', tomtomKey: 't' });
    expect(places).toHaveLength(1);
    expect(places[0]).toMatchObject({ position: [10.84, 106.66], primary: '25 Lê Đức Thọ' });
  });

  it('chưa cấu hình key thì không gọi ra ngoài', async () => {
    const fetchImpl = vi.fn();
    await expect(timDiaChi('100 Quang Trung', { fetchImpl, apiKey: '', tomtomKey: '' })).resolves.toEqual([]);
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
