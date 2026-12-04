import { useEffect, useRef, useState } from 'react';

// Hộp thoại dùng chung thay cho alert / confirm / prompt của trình duyệt:
//   thongBao(message)                 → thông báo nổi (toast) tự ẩn
//   await xacNhan(message)            → true / false
//   await nhapLieu(message, macDinh)  → chuỗi đã nhập hoặc null nếu huỷ
// <HopThoaiHost /> được gắn một lần ở gốc ứng dụng. Nếu chưa gắn, tự quay về hộp thoại của trình duyệt.

let host = null;
let nextId = 1;

const doanLoai = (message) => {
  const text = String(message || '');
  if (/lỗi|không thể|thất bại|từ chối|không hợp lệ|chưa sẵn sàng|không hỗ trợ/i.test(text)) return 'error';
  if (/thành công|đã gửi|đã xác nhận|đã ghi nhận|đã bật|đã lưu|✅|🚀/i.test(text)) return 'success';
  return 'info';
};

export function thongBao(message, { loai } = {}) {
  const text = String(message ?? '');
  if (!host) {
    window.alert(text);
    return;
  }
  host.showToast({ id: nextId++, message: text, loai: loai || doanLoai(text) });
}

export function xacNhan(message, { dongY = 'Đồng ý', huy = 'Huỷ', nguyHiem = false } = {}) {
  if (!host) return Promise.resolve(window.confirm(message));
  return new Promise((resolve) => {
    host.openDialog({ kieu: 'confirm', message: String(message ?? ''), dongY, huy, nguyHiem, resolve });
  });
}

export function nhapLieu(message, macDinh = '', { dongY = 'Xác nhận', huy = 'Huỷ', placeholder = '', kieuNhap = 'text' } = {}) {
  if (!host) return Promise.resolve(window.prompt(message, macDinh));
  return new Promise((resolve) => {
    host.openDialog({
      kieu: 'prompt', message: String(message ?? ''), macDinh: String(macDinh ?? ''), dongY, huy, placeholder, kieuNhap, resolve
    });
  });
}

const TOAST_STYLE = {
  success: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  error: 'border-rose-200 bg-rose-50 text-rose-900',
  info: 'border-slate-200 bg-white text-slate-800'
};

export function HopThoaiHost() {
  const [toasts, setToasts] = useState([]);
  const [dialog, setDialog] = useState(null);
  const [giaTri, setGiaTri] = useState('');
  const inputRef = useRef(null);
  const confirmRef = useRef(null);

  useEffect(() => {
    const timers = new Map();
    const dongToast = (id) => {
      window.clearTimeout(timers.get(id));
      timers.delete(id);
      setToasts((current) => current.filter((toast) => toast.id !== id));
    };
    host = {
      showToast: (toast) => {
        setToasts((current) => [...current.slice(-3), toast]);
        const duration = Math.min(9000, 3500 + toast.message.length * 35);
        timers.set(toast.id, window.setTimeout(() => dongToast(toast.id), duration));
      },
      openDialog: (next) => {
        setGiaTri(next.macDinh || '');
        setDialog((current) => {
          // Chỉ một hộp thoại tại một thời điểm: hộp cũ coi như bị huỷ.
          current?.resolve(current.kieu === 'confirm' ? false : null);
          return next;
        });
      },
      dongToast
    };
    return () => {
      host = null;
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, []);

  useEffect(() => {
    if (!dialog) return undefined;
    const focusTarget = dialog.kieu === 'prompt' ? inputRef.current : confirmRef.current;
    focusTarget?.focus();
    if (dialog.kieu === 'prompt') inputRef.current?.select();
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        dialog.resolve(dialog.kieu === 'confirm' ? false : null);
        setDialog(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dialog]);

  const dong = (ketQua) => {
    if (!dialog) return;
    dialog.resolve(ketQua);
    setDialog(null);
  };

  return (
    <>
      <div className="pointer-events-none fixed inset-x-0 top-3 z-[3200] flex flex-col items-center gap-2 px-4" aria-live="polite">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role={toast.loai === 'error' ? 'alert' : 'status'}
            className={`pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-2xl border px-4 py-3 text-sm font-semibold shadow-xl ${TOAST_STYLE[toast.loai] || TOAST_STYLE.info}`}
          >
            <p className="min-w-0 flex-1 whitespace-pre-line break-words">{toast.message}</p>
            <button
              type="button"
              onClick={() => host?.dongToast(toast.id)}
              className="shrink-0 rounded-lg px-1.5 text-base leading-none opacity-60 hover:opacity-100"
              aria-label="Đóng thông báo"
            >
              ×
            </button>
          </div>
        ))}
      </div>

      {dialog && (
        <div className="fixed inset-0 z-[3100] flex items-end justify-center bg-slate-900/50 p-4 sm:items-center" onClick={() => dong(dialog.kieu === 'confirm' ? false : null)}>
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="hop-thoai-noi-dung"
            onClick={(event) => event.stopPropagation()}
            onSubmit={(event) => {
              event.preventDefault();
              dong(dialog.kieu === 'confirm' ? true : giaTri);
            }}
            className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl"
          >
            <p id="hop-thoai-noi-dung" className="whitespace-pre-line text-sm font-bold text-slate-800">{dialog.message}</p>
            {dialog.kieu === 'prompt' && (
              <input
                ref={inputRef}
                type={dialog.kieuNhap}
                value={giaTri}
                placeholder={dialog.placeholder}
                onChange={(event) => setGiaTri(event.target.value)}
                className="mt-3 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
              />
            )}
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => dong(dialog.kieu === 'confirm' ? false : null)}
                className="rounded-xl px-4 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-100"
              >
                {dialog.huy}
              </button>
              <button
                ref={confirmRef}
                type="submit"
                className={`rounded-xl px-4 py-2.5 text-sm font-bold text-white ${dialog.nguyHiem ? 'bg-rose-600 hover:bg-rose-700' : 'bg-blue-600 hover:bg-blue-700'}`}
              >
                {dialog.dongY}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
