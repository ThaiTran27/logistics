import { useEffect, useRef, useState } from 'react';
import { Send, Sparkles, X } from 'lucide-react';
import { API_URL, apiFetch } from '../utils/apiFetch';

const GOI_Y = {
  shop: ['Tạo đơn gửi chị Lan 0901234567, 2kg, thu hộ 200000', 'Đơn nào đang chờ lấy hàng?', 'Tổng quan đơn hàng của tôi', 'Có hàng hoàn nào chưa nhận không?'],
  pickup_driver: ['Hôm nay tôi còn mấy điểm lấy?', 'Điểm tiếp theo ở đâu?', 'Đường đến điểm tiếp theo có kẹt không?'],
  delivery_driver: ['Hôm nay tôi còn mấy đơn?', 'Điểm tiếp theo ở đâu?', 'Đường đến điểm tiếp theo có kẹt không?', 'Hôm nay tôi phải nộp bao nhiêu COD?'],
  fleet_manager: ['Đơn nào chưa có tài xế?', 'Tự động điều phối có gì cần xử lý?', 'Có sự cố nào đang mở không?'],
  warehouse_manager: ['Kho đang có bao nhiêu đơn?', 'Đơn nào chờ phân công giao?', 'Có sự cố nào đang mở không?'],
  accountant: ['Tài xế nào đang chờ xác nhận nộp tiền?', 'Còn phải trả shop bao nhiêu?', 'Báo cáo hôm nay']
};

export default function TroLyAI({ role, trang }) {
  // Giám đốc dùng nhiều màn, nên câu gợi ý đi theo màn đang mở.
  const nhom = role !== 'director' ? role
    : trang === '/dieu-hanh' ? 'fleet_manager'
      : trang === '/ke-toan' ? 'accountant' : 'warehouse_manager';
  const [mo, setMo] = useState(false);
  const [tinNhan, setTinNhan] = useState([]);
  const [noiDung, setNoiDung] = useState('');
  const [dangHoi, setDangHoi] = useState(false);
  const [loi, setLoi] = useState('');
  const cuoiRef = useRef(null);

  useEffect(() => { cuoiRef.current?.scrollIntoView({ block: 'end' }); }, [tinNhan, dangHoi, loi, mo]);

  const hoi = async (cauHoi) => {
    const message = cauHoi.trim();
    if (!message || dangHoi) return;
    const history = tinNhan.filter((item) => item.role !== 'action').slice(-6);
    setTinNhan((cu) => [...cu, { role: 'user', content: message }]);
    setNoiDung('');
    setLoi('');
    setDangHoi(true);
    try {
      const response = await apiFetch(`${API_URL}/api/assistant`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, history })
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || 'Trợ lý chưa thể trả lời.');
      setTinNhan((cu) => [
        ...cu,
        { role: 'assistant', content: result.data.reply },
        ...(result.data.actions || []).map((deXuat) => ({ role: 'action', deXuat, trangThai: 'cho' }))
      ]);
    } catch (error) {
      setLoi(error.message);
    } finally {
      setDangHoi(false);
    }
  };

  const capNhat = (index, thayDoi) => setTinNhan((cu) => cu.map((item, i) => (i === index ? { ...item, ...thayDoi } : item)));

  const xacNhan = async (index) => {
    const { loai, form, method, path, body } = tinNhan[index].deXuat;
    if (loai === 'dien_don') {
      window.dispatchEvent(new CustomEvent('tro-ly-dien-don', { detail: form }));
      capNhat(index, { trangThai: 'xong', ketQua: 'Đã điền vào form. Chọn điểm giao, kiểm tra rồi bấm tạo đơn.' });
      setMo(false);
      return;
    }
    capNhat(index, { trangThai: 'dang' });
    try {
      const response = await apiFetch(`${API_URL}${path}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || 'Không thực hiện được.');
      capNhat(index, { trangThai: 'xong', ketQua: result.message || 'Đã thực hiện. Tải lại trang để thấy thay đổi.' });
    } catch (error) {
      capNhat(index, { trangThai: 'loi', ketQua: error.message });
    }
  };

  if (!GOI_Y[nhom]) return null;

  return (
    <>
      {mo && (
        <section aria-label="Trợ lý AI" className="fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-[110] flex h-[min(560px,70vh)] flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl sm:left-auto sm:right-5 sm:w-[400px]">
          <header className="flex items-center justify-between bg-gradient-to-r from-blue-700 to-indigo-700 px-4 py-3 text-white">
            <div>
              <p className="text-sm font-black">Trợ lý AI</p>
              <p className="text-[11px] text-blue-200">Chỉ thay đổi dữ liệu khi bạn bấm Xác nhận</p>
            </div>
            <button type="button" aria-label="Đóng trợ lý" onClick={() => setMo(false)} className="rounded-full p-2 hover:bg-white/15">
              <X size={18} />
            </button>
          </header>

          <div className="flex-1 space-y-2 overflow-y-auto bg-slate-50 p-3" aria-live="polite">
            {tinNhan.map((item, index) => (item.role === 'action' ? (
              <div key={index} className="rounded-2xl border border-amber-300 bg-amber-50 p-3 text-sm text-slate-800">
                <p className="font-black">{item.deXuat.tieu_de}</p>
                {item.deXuat.chi_tiet.map((dong) => <p key={dong} className="text-xs">{dong}</p>)}
                {item.trangThai === 'cho' && (
                  <div className="mt-2 flex gap-2">
                    <button type="button" onClick={() => xacNhan(index)} className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-black text-white">{item.deXuat.loai === 'dien_don' ? 'Điền vào form' : 'Xác nhận'}</button>
                    <button type="button" onClick={() => capNhat(index, { trangThai: 'bo', ketQua: 'Đã bỏ đề xuất.' })} className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold">Bỏ</button>
                  </div>
                )}
                {item.trangThai === 'dang' && <p className="mt-2 text-xs font-bold">Đang thực hiện…</p>}
                {item.ketQua && <p className={`mt-2 text-xs font-bold ${item.trangThai === 'loi' ? 'text-red-600' : 'text-emerald-700'}`}>{item.ketQua}</p>}
              </div>
            ) : (
              <p key={index} className={`w-fit max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-sm ${item.role === 'user' ? 'ml-auto bg-blue-600 text-white' : 'border border-slate-200 bg-white text-slate-800'}`}>
                {item.content}
              </p>
            )))}
            {dangHoi && <p className="text-xs font-medium text-slate-500">Đang xem dữ liệu…</p>}
            {loi && <p className="text-xs font-bold text-red-600">{loi}</p>}
            <div ref={cuoiRef} />
          </div>

          <div className="flex gap-2 overflow-x-auto border-t border-slate-100 px-3 py-2">
            {GOI_Y[nhom].map((goiY) => (
              <button key={goiY} type="button" disabled={dangHoi} onClick={() => hoi(goiY)} className="shrink-0 rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700 disabled:opacity-50">
                {goiY}
              </button>
            ))}
          </div>

          <form className="flex gap-2 border-t border-slate-100 p-3" onSubmit={(event) => { event.preventDefault(); hoi(noiDung); }}>
            <input value={noiDung} onChange={(event) => setNoiDung(event.target.value)} maxLength={1000} placeholder="Hỏi về công việc của bạn…" className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500" />
            <button type="submit" aria-label="Gửi" disabled={dangHoi || !noiDung.trim()} className="rounded-xl bg-blue-600 px-3 text-white disabled:opacity-50">
              <Send size={16} />
            </button>
          </form>
        </section>
      )}

      {!mo && (
        <button type="button" onClick={() => setMo(true)} title="Mở trợ lý AI" className="fixed bottom-[calc(12rem+env(safe-area-inset-bottom))] right-3 z-40 flex items-center gap-2 rounded-full bg-indigo-600 p-3 text-sm font-black text-white shadow-xl hover:bg-indigo-700 sm:right-5">
          <Sparkles size={18} />
          <span className="sr-only">Trợ lý AI</span>
        </button>
      )}
    </>
  );
}
