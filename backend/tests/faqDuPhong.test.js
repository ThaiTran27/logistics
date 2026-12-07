import { describe, expect, it } from 'vitest';
import faq from '../services/faqDuPhong.js';

const { traLoiDuPhong, MAC_DINH } = faq;

describe('câu trả lời dự phòng', () => {
  it.each([
    ['Cước giao hàng bao nhiêu?', 'Ước tính cước phí'],
    ['phi ship the nao', 'Ước tính cước phí'],
    ['Khi nào shop nhận tiền COD?', 'thu hộ'],
    ['Làm sao tạo đơn?', 'tài khoản cửa hàng'],
    ['Tôi muốn tra cứu đơn', 'mã vận đơn'],
    ['Hàng của tôi bị vỡ', 'Rất tiếc'],
    ['Tôi muốn hủy đơn', 'hủy hoặc sửa đơn'],
    ['Bưu cục ở đâu?', 'Nguyễn Văn Bảo'],
    ['Xin chào', 'Chào bạn']
  ])('"%s" trả đúng chủ đề', (cauHoi, doanMongDoi) => {
    expect(traLoiDuPhong(cauHoi)).toContain(doanMongDoi);
  });

  it('câu ngoài chủ đề nhận câu mặc định', () => {
    expect(traLoiDuPhong('Thời tiết hôm nay thế nào')).toBe(MAC_DINH);
    expect(traLoiDuPhong('')).toBe(MAC_DINH);
  });
});

describe('yêu cầu gặp nhân viên', () => {
  it('chỉ chuyển khi khách xin gặp người thật', () => {
    expect(faq.canGapNhanVien('Cho tôi gặp nhân viên')).toBe(true);
    expect(faq.canGapNhanVien('chuyển tôi sang CSKH giúp')).toBe(true);
    expect(faq.canGapNhanVien('Cước giao hàng bao nhiêu?')).toBe(false);
    expect(faq.canGapNhanVien('Nhân viên giao hàng đến khi nào?')).toBe(false);
  });
});
