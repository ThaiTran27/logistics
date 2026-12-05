import { describe, expect, it, vi } from 'vitest';
import troLy from '../services/troLy.js';

const { hoiTroLy, congCuTheoVaiTro } = troLy;
const goiCongCu = (name, args = '{}') => ({ tool_calls: [{ id: 'c1', type: 'function', function: { name, arguments: args } }] });

describe('trợ lý nội bộ', () => {
  it('mỗi vai trò chỉ thấy chức năng của mình', () => {
    const ten = (role) => congCuTheoVaiTro(role).map(([name]) => name);
    expect(ten('shop')).toEqual(['don_hang_cua_shop', 'hang_hoan_cho_nhan']);
    expect(ten('delivery_driver')).toEqual(['lo_trinh_hom_nay', 'tien_cod_phai_nop']);
    expect(ten('accountant')).toContain('cong_no_phai_tra_shop');
    expect(ten('warehouse_manager')).toEqual(['don_can_xu_ly', 'su_co_dang_mo']);
    expect(ten('fleet_manager')).toContain('tu_dong_dieu_phoi');
    expect(ten('customer')).toEqual([]);
  });

  it('chạy chức năng, gửi kết quả đã lược thông tin người nhận cho AI', async () => {
    const goiApi = vi.fn().mockResolvedValue([
      { tracking_code: 'VTP1', status: 'pending', cod_amount: '50000', receiver_phone: '0900000000' }
    ]);
    const goiAI = vi.fn()
      .mockResolvedValueOnce(goiCongCu('don_hang_cua_shop'))
      .mockResolvedValueOnce({ content: 'Bạn có 1 đơn chờ lấy.' });

    await expect(hoiTroLy({ role: 'shop', message: 'Đơn nào chưa lấy?', goiAI, goiApi }))
      .resolves.toBe('Bạn có 1 đơn chờ lấy.');
    expect(goiApi).toHaveBeenCalledWith('/api/orders');
    const toolMessage = goiAI.mock.calls[1][0].find((item) => item.role === 'tool');
    expect(toolMessage.content).toContain('VTP1');
    expect(toolMessage.content).not.toContain('0900000000');
  });

  it('không chạy chức năng của vai trò khác dù AI yêu cầu', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const goiApi = vi.fn();
    const goiAI = vi.fn()
      .mockResolvedValueOnce(goiCongCu('cong_no_phai_tra_shop'))
      .mockResolvedValueOnce({ content: 'Không có quyền.' });

    await hoiTroLy({ role: 'shop', message: 'Công nợ?', goiAI, goiApi });
    expect(goiApi).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });
});
