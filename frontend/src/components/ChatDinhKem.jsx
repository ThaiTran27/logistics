import { useEffect, useRef, useState } from 'react';
import { FileText, ImagePlus, Mic, Send, Trash2 } from 'lucide-react';
import { API_URL, apiFetch, resolveApiAssetUrl } from '../utils/apiFetch.js';

const KIEU_CHO_PHEP = 'image/jpeg,image/png,image/webp,application/pdf,audio/webm,audio/ogg,audio/mpeg,audio/mp4,audio/wav';
const GHI_AM_TOI_DA_GIAY = 120;

// Gửi một tệp (ảnh, PDF, ghi âm) lên phiên chat. headers: ví dụ { 'X-Chat-Token': ... } cho khách.
export async function guiTepChat(sessionId, tep, headers = {}) {
  const formData = new FormData();
  formData.append('image', tep);
  const response = await apiFetch(`${API_URL}/api/chat/sessions/${sessionId}/images`, { method: 'POST', headers, body: formData });
  const result = await response.json();
  if (!response.ok || !result.success) throw new Error(result.message || 'Không thể gửi tệp.');
  return result.data;
}

// Hiển thị tệp đính kèm theo đuôi tệp: ảnh, ghi âm hoặc PDF.
export function NoiDungDinhKem({ url }) {
  if (!url) return null;
  const href = resolveApiAssetUrl(url);
  if (/\.(webm|ogg|mp3|m4a|wav)$/i.test(url)) {
    return <audio controls preload="metadata" src={href} className="mt-1.5 h-10 w-56 max-w-full" />;
  }
  if (/\.pdf$/i.test(url)) {
    return (
      <a href={href} target="_blank" rel="noreferrer" className="mt-1.5 flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-blue-700 underline">
        <FileText size={16} /> Mở tệp PDF
      </a>
    );
  }
  return (
    <a href={href} target="_blank" rel="noreferrer">
      <img src={href} alt="Ảnh đính kèm" className="mt-1.5 max-h-56 max-w-full rounded-xl border border-slate-200 object-contain" />
    </a>
  );
}

function chonKieuGhiAm() {
  if (typeof MediaRecorder === 'undefined') return '';
  return ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']
    .find((kieu) => MediaRecorder.isTypeSupported?.(kieu)) || '';
}

// Nút chọn ảnh/PDF và nút ghi âm. onChon(file) được gọi khi người dùng chọn tệp hoặc bấm gửi bản ghi âm.
export function NutDinhKem({ onChon, disabled = false, onLoi = () => {} }) {
  const inputRef = useRef(null);
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const huyRef = useRef(false);
  const [dangGhi, setDangGhi] = useState(false);
  const [giay, setGiay] = useState(0);

  const dungDongHo = () => { clearInterval(timerRef.current); timerRef.current = null; };
  useEffect(() => () => {
    dungDongHo();
    huyRef.current = true;
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
  }, []);

  const chonTep = (event) => {
    const tep = event.target.files?.[0];
    event.target.value = '';
    if (tep) onChon(tep);
  };

  const batDauGhi = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      onLoi('Thiết bị này chưa hỗ trợ ghi âm. Bạn có thể chọn tệp ghi âm có sẵn.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const kieu = chonKieuGhiAm();
      const recorder = new MediaRecorder(stream, kieu ? { mimeType: kieu } : undefined);
      chunksRef.current = [];
      huyRef.current = false;
      recorder.ondataavailable = (event) => { if (event.data.size) chunksRef.current.push(event.data); };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        dungDongHo();
        setDangGhi(false);
        if (huyRef.current || !chunksRef.current.length) return;
        const loai = (recorder.mimeType || kieu || 'audio/webm').split(';')[0];
        const duoi = loai === 'audio/mp4' ? 'm4a' : loai === 'audio/ogg' ? 'ogg' : 'webm';
        onChon(new File(chunksRef.current, `ghi-am.${duoi}`, { type: loai }));
      };
      recorder.start();
      recorderRef.current = recorder;
      setGiay(0);
      setDangGhi(true);
      timerRef.current = setInterval(() => {
        setGiay((current) => {
          if (current + 1 >= GHI_AM_TOI_DA_GIAY && recorder.state === 'recording') recorder.stop();
          return current + 1;
        });
      }, 1000);
    } catch {
      onLoi('Không mở được micro. Hãy cho phép trình duyệt dùng micro rồi thử lại.');
    }
  };

  const guiGhiAm = () => { huyRef.current = false; if (recorderRef.current?.state === 'recording') recorderRef.current.stop(); };
  const huyGhiAm = () => { huyRef.current = true; if (recorderRef.current?.state === 'recording') recorderRef.current.stop(); };

  if (dangGhi) {
    return (
      <div className="flex items-center gap-2 rounded-full border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700" role="status">
        <span className="h-2 w-2 animate-pulse rounded-full bg-red-600" />
        Đang ghi âm {Math.floor(giay / 60)}:{String(giay % 60).padStart(2, '0')}
        <button type="button" aria-label="Hủy ghi âm" onClick={huyGhiAm} className="rounded-full p-1.5 text-slate-500 hover:bg-white"><Trash2 size={15} /></button>
        <button type="button" aria-label="Gửi ghi âm" onClick={guiGhiAm} className="rounded-full bg-red-600 p-1.5 text-white"><Send size={14} /></button>
      </div>
    );
  }

  return (
    <>
      <input ref={inputRef} type="file" accept={KIEU_CHO_PHEP} className="hidden" onChange={chonTep} />
      <button type="button" disabled={disabled} aria-label="Gửi ảnh hoặc tệp PDF" title="Gửi ảnh hoặc tệp PDF" onClick={() => inputRef.current?.click()} className="rounded-full border border-slate-200 p-2.5 text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-50">
        <ImagePlus size={17} />
      </button>
      <button type="button" disabled={disabled} aria-label="Ghi âm gửi tin nhắn thoại" title="Ghi âm" onClick={batDauGhi} className="rounded-full border border-slate-200 p-2.5 text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-50">
        <Mic size={17} />
      </button>
    </>
  );
}
