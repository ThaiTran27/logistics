import { useCallback, useEffect, useRef, useState } from 'react';
import { API_URL, apiFetch } from '../../utils/apiFetch.js';

const URL_TU_DONG = `${API_URL}/api/dispatcher/auto-dispatch`;
const NHIEM_VU = { pickup: 'Lấy hàng', delivery: 'Giao hàng' };

// Server tự phân công; điều phối viên chỉ theo dõi và xử lý các trường hợp được liệt kê ở đây.
export default function TuDongDieuPhoi({ onChange }) {
  const [duLieu, setDuLieu] = useState(null);
  const [loi, setLoi] = useState('');
  const [dangLuu, setDangLuu] = useState(false);
  const lanPhanCuoi = useRef('');

  const nhan = useCallback((data) => {
    setDuLieu(data);
    setLoi('');
    const moiNhat = data.recent[0]?.at || '';
    if (moiNhat !== lanPhanCuoi.current) {
      lanPhanCuoi.current = moiNhat;
      onChange?.();
    }
  }, [onChange]);

  const goi = useCallback(async (options) => {
    try {
      const response = await apiFetch(URL_TU_DONG, options);
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || 'Không tải được tự động điều phối.');
      nhan(result.data);
    } catch (error) {
      setLoi(error.message || 'Không kết nối được máy chủ.');
    }
  }, [nhan]);

  useEffect(() => {
    const first = window.setTimeout(goi, 0);
    const timer = window.setInterval(goi, 15000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [goi]);

  const batTat = async () => {
    setDangLuu(true);
    await goi({
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: !duLieu.enabled })
    });
    setDangLuu(false);
  };

  const bat = Boolean(duLieu?.enabled);
  return (
    <section className="mb-8 rounded-[24px] border border-emerald-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-slate-900">Tự động điều phối: {duLieu ? (bat ? 'ĐANG BẬT' : 'ĐANG TẮT') : '...'}</h2>
          <p className="mt-1 text-xs text-slate-600">Máy chủ tự phân đơn lấy và giao mỗi 30 giây. Đơn hoàn hàng vẫn phân công tay.</p>
        </div>
        <button type="button" onClick={batTat} disabled={!duLieu || dangLuu} className={`rounded-xl px-5 py-3 font-black text-white disabled:opacity-50 ${bat ? 'bg-slate-700' : 'bg-emerald-700'}`}>
          {dangLuu ? 'Đang xử lý...' : bat ? 'Tắt tự động' : 'Bật tự động'}
        </button>
      </div>
      {loi && <p role="alert" className="mt-3 rounded-lg bg-rose-50 p-3 text-sm font-bold text-rose-800">{loi}</p>}
      {bat && (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div>
            <h3 className="text-sm font-black text-amber-800">Cần xử lý ({duLieu.exceptions.length})</h3>
            <ul className="mt-2 max-h-56 space-y-2 overflow-auto text-xs">
              {duLieu.exceptions.length === 0 && <li className="text-slate-500">Không có trường hợp nào.</li>}
              {duLieu.exceptions.map((item) => (
                <li key={`${item.type}-${item.order_id || item.driver_id}`} className="rounded-lg bg-amber-50 p-2 text-amber-900">
                  {item.type === 'order' && <b className="font-mono">{item.tracking_code} · {NHIEM_VU[item.task_type]}: </b>}
                  {item.reason}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="text-sm font-black text-emerald-800">Vừa phân công</h3>
            <ul className="mt-2 max-h-56 space-y-2 overflow-auto text-xs">
              {duLieu.recent.length === 0 && <li className="text-slate-500">Chưa có đơn nào.</li>}
              {duLieu.recent.map((item) => (
                <li key={`${item.order_id}-${item.at}`} className="rounded-lg bg-emerald-50 p-2 text-emerald-900">
                  <b className="font-mono">{item.tracking_code} · {NHIEM_VU[item.task_type]}</b> → {item.driver_name}: {item.reason}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}
