import { describe, expect, it, vi } from 'vitest';
import troLy from '../services/troLy.js';

const { hoiTroLy, congCuTheoVaiTro } = troLy;
const goiCongCu = (name, args = '{}') => ({ tool_calls: [{ id: 'c1', type: 'function', function: { name, arguments: args } }] });

describe('trợ lý nội bộ', () => {
  it('mỗi vai trò chỉ thấy chức năng của mình', () => {
    const ten = (role) => congCuTheoVaiTro(role).map(([name]) => name);
    expect(ten('shop')).toEqual(['don_hang_cua_shop', 'hang_hoan_cho_nhan', 'dien_san_don']);
    expect(ten('delivery_driver')).toEqual(['lo_trinh_hom_nay', 'tinh_hinh_giao_thong', 'tien_cod_phai_nop']);
    expect(ten('accountant')).toContain('cong_no_phai_tra_shop');
    expect(ten('warehouse_manager')).toEqual(['don_can_xu_ly', 'su_co_dang_mo', 'de_xuat_phan_cong']);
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

  it('phân công chỉ tạo đề xuất, không ghi dữ liệu', async () => {
    const goiApi = vi.fn(async (path) => (path === '/api/orders'
      ? [{ id: 7, tracking_code: 'VTP1', status: 'pending' }]
      : [{ id: 3, full_name: 'Trần Văn Bình' }]));
    const goiAI = vi.fn()
      .mockResolvedValueOnce(goiCongCu('de_xuat_phan_cong', '{"ma_van_don":"vtp1","ten_tai_xe":"binh"}'))
      .mockResolvedValueOnce({ content: 'Bạn bấm Xác nhận nhé.' });
    const deXuat = [];

    await hoiTroLy({ role: 'fleet_manager', message: 'Giao VTP1 cho Bình', goiAI, goiApi, deXuat });
    expect(deXuat).toEqual([expect.objectContaining({
      method: 'PUT', path: '/api/orders/7/assign', body: { shipper_id: 3, task_type: 'pickup' }
    })]);
    expect(goiApi.mock.calls.map(([path]) => path)).toEqual(['/api/orders', '/api/shippers?type=pickup']);
  });

  it('điền sẵn đơn không gọi API và bỏ giá trị sai', async () => {
    const goiApi = vi.fn();
    const goiAI = vi.fn()
      .mockResolvedValueOnce(goiCongCu('dien_san_don', '{"ten_nguoi_nhan":"Lan","so_dien_thoai":"abc","can_nang_kg":2,"tien_cod":200000}'))
      .mockResolvedValueOnce({ content: 'Đã soạn.' });
    const deXuat = [];

    await hoiTroLy({ role: 'shop', message: 'Gửi cho Lan', goiAI, goiApi, deXuat });
    expect(goiApi).not.toHaveBeenCalled();
    expect(deXuat[0].form).toEqual({ receiver_name: 'Lan', weight_kg: '2', cod_amount: '200000' });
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
