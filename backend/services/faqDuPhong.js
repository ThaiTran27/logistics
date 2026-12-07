'use strict';

// Câu trả lời soạn sẵn, dùng khi nhà cung cấp AI lỗi hoặc chưa cấu hình.
// Không ghi giá cụ thể: giá thật nằm trong bảng shipping_rates và có thể thay đổi.

const boDau = (text) => String(text || '')
  .toLowerCase()
  .normalize('NFD')
  .replace(/[̀-ͯ]/g, '')
  .replace(/đ/g, 'd')
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();

// Thứ tự quan trọng: chủ đề cụ thể đứng trước, lời chào đứng cuối.
const CHU_DE = [
  {
    tuKhoa: ['khieu nai', 'that lac', 'bi mat', 'hu hong', 'bi hong', 'bi vo', 'boi thuong', 'den bu'],
    traLoi: 'Rất tiếc về sự cố này. Bạn vui lòng chọn "Gặp Nhân Viên CSKH" trong khung chat hoặc gọi hotline 1900 8095, kèm mã vận đơn và ảnh kiện hàng để được kiểm tra.'
  },
  {
    tuKhoa: ['cod', 'thu ho', 'doi soat', 'tien thu'],
    traLoi: 'COD là tiền thu hộ khi giao hàng: tài xế thu của người nhận, sau đó được đối soát và chuyển lại cho shop. Shop theo dõi trong phần quản lý của tài khoản cửa hàng; cần kiểm tra khoản cụ thể thì liên hệ CSKH.'
  },
  {
    tuKhoa: ['hoan hang', 'tra hang', 'hang hoan', 'doi tra', 'khong nhan hang'],
    traLoi: 'Khi đơn không giao được, hàng được chuyển sang trạng thái đang hoàn để gửi lại người gửi. Bạn theo dõi bằng mã vận đơn, hoặc liên hệ CSKH nếu cần xử lý gấp.'
  },
  {
    tuKhoa: ['huy don', 'huy hang', 'sua don', 'doi dia chi', 'doi so dien thoai'],
    traLoi: 'Để hủy hoặc sửa đơn, bạn nên liên hệ CSKH càng sớm càng tốt (chọn "Gặp Nhân Viên CSKH" hoặc gọi 1900 8095) và cung cấp mã vận đơn. Đơn đã được lấy có thể không còn sửa được.'
  },
  {
    tuKhoa: ['tao don', 'dat don', 'gui hang', 'len don', 'dang ky shop', 'mo shop'],
    traLoi: 'Bạn đăng nhập tài khoản cửa hàng, vào phần quản lý đơn hàng, nhập thông tin người nhận, điểm giao, cân nặng và kích thước kiện. Hệ thống báo cước trước khi bạn xác nhận tạo đơn.'
  },
  {
    tuKhoa: ['gia cuoc', 'cuoc', 'bang gia', 'gia ship', 'phi ship', 'phi giao', 'phi van chuyen', 'bao nhieu tien', 'gia bao nhieu'],
    traLoi: 'Cước phụ thuộc loại dịch vụ, cân nặng, kích thước, quãng đường và hàng dễ vỡ. Bạn xem mục "Bảng giá" hoặc dùng "Ước tính cước phí" trên trang web để có con số theo đơn của mình.'
  },
  {
    tuKhoa: ['tra cuu', 'van don', 'don hang cua', 'don cua toi', 'don cua minh', 'hang toi dau', 'don toi dau', 'kiem tra don'],
    traLoi: 'Bạn gửi mã vận đơn (dạng VTP...VN) ngay trong khung chat này, hoặc dùng mục "Tra cứu vận đơn" trên trang web để xem trạng thái.'
  },
  {
    tuKhoa: ['bao lau', 'may ngay', 'may gio', 'thoi gian giao', 'khi nao giao', 'khi nao toi', 'giao nhanh'],
    traLoi: 'Thời gian giao tùy loại dịch vụ (tiết kiệm, tiêu chuẩn, hỏa tốc) và lịch điều phối. Bạn gửi mã vận đơn để xem đơn đang ở bước nào.'
  },
  {
    tuKhoa: ['khu vuc', 'pham vi', 'giao toi', 'giao den', 'tinh khac', 'lien tinh'],
    traLoi: 'Hiện hệ thống nhận lấy và giao hàng trong khu vực Gò Vấp.'
  },
  {
    tuKhoa: ['buu cuc', 'tong kho', 'kho tong', 'dia chi cong ty', 'o dau', 'gio mo cua', 'gio lam viec'],
    traLoi: 'Bưu cục Gò Vấp (Tổng kho): Số 2 Nguyễn Văn Bảo, Gò Vấp, mở cửa 06:00 - 22:00.'
  },
  {
    tuKhoa: ['hotline', 'tong dai', 'lien he', 'so dien thoai', 'cskh', 'nhan vien', 'ho tro'],
    traLoi: 'Bạn gọi hotline 1900 8095 hoặc chọn "Gặp Nhân Viên CSKH" trong khung chat.'
  },
  {
    tuKhoa: ['cam on', 'thank', 'thanks'],
    traLoi: 'Cảm ơn bạn đã sử dụng Smart Logistics. Cần thêm gì bạn cứ nhắn nhé.'
  },
  {
    tuKhoa: ['xin chao', 'chao', 'hello', 'hi', 'alo'],
    traLoi: 'Chào bạn! Mình có thể hỗ trợ về cước phí, tạo đơn, tra cứu vận đơn, COD và hàng hoàn. Bạn cần hỏi gì?'
  }
];

const MAC_DINH = 'Trợ lý AI đang bận nên mình chưa trả lời được câu này. Bạn có thể hỏi về cước phí, tạo đơn, tra cứu vận đơn, COD, hàng hoàn, hoặc chọn "Gặp Nhân Viên CSKH" (hotline 1900 8095).';

function traLoiDuPhong(message) {
  const cau = ` ${boDau(message)} `;
  const chuDe = CHU_DE.find((item) => item.tuKhoa.some((tu) => cau.includes(` ${tu} `)));
  return chuDe ? chuDe.traLoi : MAC_DINH;
}

// Khách chủ động xin gặp người thật thì chuyển CSKH, không hỏi AI.
function canGapNhanVien(message) {
  return /(gap|noi chuyen voi|chat voi|chuyen|ket noi)( toi)?( voi| den| sang)? (nhan vien|cskh|nguoi that|tu van vien|tong dai vien)/.test(boDau(message));
}

module.exports = { traLoiDuPhong, canGapNhanVien, MAC_DINH };
