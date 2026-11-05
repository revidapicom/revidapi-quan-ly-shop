import { useEffect, useRef, useState } from 'react';
import KhungLocal from './KhungLocal';
import { mayChu, docKetNoi } from '../lib/dong-bo';
import { hoiAI } from '../lib/ung-dung';
import { useModels, ChonModel, lop, the } from '../pages/dashboard/ung-dung/CongCuAI';

/** Hộp chat thật của Kênh Chat: tin Zalo/Fanpage/Telegram/web khách nhắn vào, bot đã trả lời gì, nhân viên trả lời tiếp. */
type Cuoc = { khoa: string; kenh: string; ten: string; chua_doc: number; tin_cuoi: string; luc: number; vai_cuoi?: string; xong?: number };
type Tin = { id: number; vai: string; chu: string; luc: number; nguon?: string };
const KENH: Record<string, [string, string]> = {
  zalo: ['Zalo', 'ri-chat-3-fill text-[#0068ff]'], zaloOA: ['Zalo OA', 'ri-chat-3-fill text-[#0068ff]'],
  facebook: ['Fanpage', 'ri-messenger-fill text-[#1877f2]'], telegram: ['Telegram', 'ri-telegram-fill text-[#229ed9]'], web: ['Website', 'ri-global-line text-emerald-600'],
};
const gio = (t: number) => new Date(t).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });

type TT = { kenh?: Record<string, string>; qr?: string; cauHinh?: Record<string, any> }; // eslint-disable-line @typescript-eslint/no-explicit-any
const xanh = (t = '') => /đang chạy|sẵn sàng/i.test(t);

/** Kênh nhận tin: trạng thái từng kênh + nối Zalo (QR) và Telegram ngay tại đây; Fanpage/Zalo OA mở trang quản trị máy chủ. */
function KetNoiKenh({ children }: { children?: React.ReactNode }) {
  const [tt, setTt] = useState<TT>({}), [mo, setMo] = useState(false), [tg, setTg] = useState(''), [bao, setBao] = useState('');
  const nap = () => mayChu<TT>('/api/trang-thai').then((d) => { setTt(d); setBao(''); }).catch((e) => setBao(e.message));
  useEffect(() => { void nap(); const t = setInterval(nap, 4e3); return () => clearInterval(t); }, []);
  const lam = async (f: () => Promise<unknown>, xong: string) => { setBao('Đang xử lý…'); try { await f(); setBao(xong); await nap(); } catch (e) { setBao((e as Error).message); } };
  // /api/cau-hinh ghi đè cả cấu hình: gửi lại bản đang có (ô bí mật để dạng ••••, máy chủ giữ nguyên) và chỉ đổi token Telegram.
  const luuTg = () => lam(() => mayChu('/api/cau-hinh', { ...tt.cauHinh, telegram: { ...tt.cauHinh?.telegram, token: tg.trim() } }), 'Đã lưu token Telegram — bot sẽ tự nối.');
  const k = tt.kenh || {}, ds: [string, string][] = [['zalo', 'Zalo cá nhân'], ['zaloOA', 'Zalo OA'], ['facebook', 'Fanpage'], ['telegram', 'Telegram bot']];
  const quanTri = (docKetNoi()?.url || '').replace(/\/+$/, '') + '/quan-tri';
  return (
    <div className="mb-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        {children}
        <span className="ml-auto flex flex-wrap items-center gap-2 text-xs text-gray-500">
          {ds.map(([id, ten]) => (
            <span key={id} title={`${ten}: ${k[id] || '…'}`} className="flex items-center gap-1">
              <i className={`w-2 h-2 rounded-full ${xanh(k[id]) ? 'bg-emerald-500' : 'bg-gray-300 dark:bg-gray-600'}`} />{ten.replace(' cá nhân', '').replace(' bot', '')}
            </span>))}
          <button type="button" onClick={() => setMo(!mo)} className="text-blue-600 font-medium">{mo ? 'Đóng' : 'Nối kênh'}</button>
        </span>
      </div>
      {mo && <div className={`${the} p-3 grid md:grid-cols-3 gap-4 mt-2 text-sm`}>
        <div>
          <p className="font-medium mb-1"><i className="ri-chat-3-fill text-[#0068ff]" /> Zalo cá nhân</p>
          <p className="text-xs text-gray-500 mb-2">Bấm lấy mã, mở Zalo trên điện thoại → biểu tượng QR → quét.</p>
          <div className="flex gap-2">
            <button type="button" className="px-3 py-1.5 rounded-lg bg-[#0068ff] text-white" onClick={() => void lam(() => mayChu('/api/zalo/qr', {}), 'Đang tạo mã QR…')}>Lấy mã QR</button>
            {xanh(k.zalo) && <button type="button" className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700" onClick={() => void lam(() => mayChu('/api/zalo/ngat', {}), 'Đã ngắt Zalo.')}>Ngắt</button>}
          </div>
          {tt.qr && <img src={tt.qr} alt="Mã QR đăng nhập Zalo" className="w-48 mt-2 bg-white p-2 rounded-lg" />}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); if (tg.trim()) void luuTg(); }}>
          <p className="font-medium mb-1"><i className="ri-telegram-fill text-[#229ed9]" /> Telegram bot</p>
          <p className="text-xs text-gray-500 mb-2">Tạo bot ở @BotFather, dán token. Đang lưu: {tt.cauHinh?.telegram?.token || 'chưa có'}</p>
          <div className="flex gap-2">
            <input type="password" autoComplete="off" className={`${lop} text-sm`} placeholder="123456:ABC…" value={tg} onChange={(e) => setTg(e.target.value)} />
            <button type="submit" className="px-3 py-1.5 rounded-lg bg-[#229ed9] text-white shrink-0">Lưu</button>
          </div>
        </form>
        <div>
          <p className="font-medium mb-1"><i className="ri-messenger-fill text-[#1877f2]" /> Fanpage · Zalo OA</p>
          <p className="text-xs text-gray-500 mb-2">Cần webhook và mã xác minh của app, cấu hình ở trang quản trị máy chủ chat.</p>
          <a href={quanTri} target="_blank" rel="noreferrer" className="inline-block px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700">Mở trang cấu hình ↗</a>
        </div>
      </div>}
      {bao && <p className="text-xs text-gray-500 mt-2">{bao}</p>}
    </div>
  );
}

export default function HopChat() {
  const m = useModels();
  const [ds, setDs] = useState<Cuoc[]>([]), [tim, setTim] = useState(''), [loc, setLoc] = useState('');
  const [mo, setMo] = useState(''), [tin, setTin] = useState<Tin[]>([]), [chu, setChu] = useState('');
  const [dang, setDang] = useState(''), [loi, setLoi] = useState('');
  const cuoi = useRef<HTMLDivElement>(null);
  const napDs = () => mayChu<Cuoc[]>(`/api/hop-thu?tim=${encodeURIComponent(tim)}`).then((d) => { setDs(Array.isArray(d) ? d : []); setLoi(''); }).catch((e) => setLoi(e.message));
  const napTin = (k = mo) => k ? mayChu<{ tin: Tin[] }>(`/api/hop-thu/tin?khoa=${encodeURIComponent(k)}`).then((d) => { setTin(d.tin || []); setLoi(''); }).catch((e) => setLoi(e.message)) : Promise.resolve();
  useEffect(() => { void napDs(); const t = setInterval(() => { void napDs(); void napTin(); }, 5e3); return () => clearInterval(t); }, [tim, mo]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { cuoi.current?.scrollIntoView({ block: 'end' }); }, [tin.length]);

  async function gui() {
    if (!chu.trim() || !mo) return;
    setDang('Đang gửi…');
    try { await mayChu('/api/hop-thu/gui', { khoa: mo, chu }); setChu(''); await napTin(); } catch (e) { setLoi((e as Error).message); }
    setDang('');
  }
  async function goiY() {
    setDang('AI đang soạn…');
    try {
      const ls = tin.filter((t) => t.vai !== 'loi' && t.vai !== 'ghi_chu').slice(-20).map((t) => `${t.vai === 'khach' ? 'Khách' : 'Shop'}: ${t.chu}`).join('\n');
      setChu((await hoiAI(m.model, [
        { role: 'system', content: 'Bạn là nhân viên chăm sóc khách của cửa hàng. Soạn MỘT câu trả lời tiếp theo cho khách: ngắn, lịch sự, đúng trọng tâm, không bịa giá hay chính sách. Chỉ trả về câu trả lời.' },
        { role: 'user', content: ls },
      ])).trim());
    } catch (e) { setLoi((e as Error).message); }
    setDang('');
  }

  const c = ds.find((x) => x.khoa === mo);
  const hien = ds.filter((x) => !loc || x.kenh === loc);
  const dem = { moi: ds.filter((x) => x.chua_doc).length, cho: ds.filter((x) => x.vai_cuoi === 'khach').length };
  return (
    <KhungLocal duong="/hop-chat" tieuDe="Hộp chat khách" icon="ri-chat-smile-3-line"
      mo="Tin khách nhắn Zalo, Fanpage, Telegram, website về một chỗ. Bot trả lời trước, bạn vào trả lời tiếp thì bot tạm im.">
      <KetNoiKenh>
        <span>Chưa đọc <b>{dem.moi}</b></span><span>Khách chờ <b>{dem.cho}</b></span><span className="text-gray-500">Tổng {ds.length}</span>
        {loi && <span className="text-red-600">{loi}</span>}
      </KetNoiKenh>
      <div className="grid md:grid-cols-[320px_1fr] gap-3 min-h-[520px]">
        <div className={`${the} p-2 flex flex-col`}>
          <div className="flex gap-2 mb-2">
            <input className={`${lop} text-sm`} placeholder="Tìm tên, tin…" value={tim} onChange={(e) => setTim(e.target.value)} />
            <select className={`${lop} !w-auto text-sm`} value={loc} onChange={(e) => setLoc(e.target.value)}>
              <option value="">Tất cả</option>{Object.entries(KENH).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}
            </select>
          </div>
          <div className="overflow-y-auto flex-1 max-h-[600px]">
            {!hien.length && <p className="text-sm text-gray-400 p-4 text-center">Chưa có tin nhắn. Bấm “Nối kênh” ở trên — nối xong tin khách tự về đây.</p>}
            {hien.map((x) => (
              <button key={x.khoa} type="button" onClick={() => { setMo(x.khoa); void napTin(x.khoa); }}
                className={`w-full text-left px-2 py-2 rounded-lg flex gap-2 ${mo === x.khoa ? 'bg-emerald-50 dark:bg-emerald-500/10' : 'hover:bg-gray-50 dark:hover:bg-gray-800'}`}>
                <i className={`${KENH[x.kenh]?.[1] || 'ri-chat-1-line'} text-lg`} />
                <span className="flex-1 min-w-0">
                  <span className="flex justify-between gap-2"><b className="truncate text-sm">{x.ten || 'Khách'}</b><span className="text-[11px] text-gray-400 shrink-0">{gio(x.luc)}</span></span>
                  <span className="flex gap-2"><span className="truncate text-xs text-gray-500 flex-1">{x.vai_cuoi === 'khach' ? '' : '↩ '}{x.tin_cuoi}</span>
                    {!!x.chua_doc && <span className="text-[11px] bg-red-500 text-white rounded-full px-1.5">{x.chua_doc}</span>}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
        <div className={`${the} flex flex-col`}>
          {!c ? <p className="m-auto text-sm text-gray-400">Chọn một cuộc chat bên trái.</p> : <>
            <div className="px-4 py-2 border-b border-gray-100 dark:border-gray-800 flex items-center gap-2">
              <i className={KENH[c.kenh]?.[1]} /><b>{c.ten || 'Khách'}</b><span className="text-xs text-gray-500">{KENH[c.kenh]?.[0] || c.kenh}</span>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-2 max-h-[520px]">
              {tin.map((t) => t.vai === 'ghi_chu' || t.vai === 'loi'
                ? <p key={t.id} className={`text-center text-xs ${t.vai === 'loi' ? 'text-red-500' : 'text-gray-400'}`}>{t.chu}</p>
                : <div key={t.id} className={`flex ${t.vai === 'khach' ? '' : 'justify-end'}`}>
                    <div className={`max-w-[75%] rounded-2xl px-3 py-2 text-sm whitespace-pre-wrap ${t.vai === 'khach' ? 'bg-gray-100 dark:bg-gray-800' : t.vai === 'nhan_vien' ? 'bg-emerald-600 text-white' : 'bg-blue-50 dark:bg-blue-500/10'}`}>
                      {t.chu}
                      <p className={`text-[10px] mt-1 ${t.vai === 'nhan_vien' ? 'text-emerald-100' : 'text-gray-400'}`}>{t.vai === 'khach' ? '' : t.vai === 'nhan_vien' ? (t.nguon || 'Nhân viên') + ' · ' : 'Bot · '}{gio(t.luc)}</p>
                    </div>
                  </div>)}
              <div ref={cuoi} />
            </div>
            <div className="border-t border-gray-100 dark:border-gray-800 p-3 space-y-2">
              <textarea rows={2} className={`${lop} text-sm`} placeholder="Trả lời khách… (Enter gửi, Shift+Enter xuống dòng)" value={chu}
                onChange={(e) => setChu(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void gui(); } }} />
              <div className="flex flex-wrap items-end gap-2">
                <ChonModel {...m} />
                <button type="button" disabled={!!dang || !tin.length} onClick={() => void goiY()} className="px-3 py-1.5 rounded-lg text-sm border border-gray-200 dark:border-gray-700 disabled:opacity-50">AI gợi ý</button>
                <button type="button" disabled={!!dang || !chu.trim()} onClick={() => void gui()} className="px-4 py-1.5 rounded-lg text-sm bg-emerald-600 text-white disabled:opacity-50">Gửi</button>
                {dang && <span className="text-sm text-gray-500">{dang}</span>}
              </div>
            </div>
          </>}
        </div>
      </div>
    </KhungLocal>
  );
}
