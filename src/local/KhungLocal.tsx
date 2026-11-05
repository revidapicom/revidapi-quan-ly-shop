import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { KHOA_KEY, docKey } from './supabase-local';
import { docKetNoi, theoDoi, trangThai } from '../lib/dong-bo';
import { NHOM_LOCAL, AI_ID, layUng, UNG_LOCAL } from './ds';
import { duocMo, toi as nguoiDung } from '../lib/quyen';

/**
 * Khung bản chạy trên máy khách (thay KhungUngDung): thanh bên chia nhóm, tìm nhanh Ctrl K,
 * ô API key, đổi sáng/tối. Bố cục học các phần mềm quản lý bán hàng phổ biến (thanh trái + đầu trang).
 */
const boDau = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();

function useGiaoDien() {
  const [toi, setToi] = useState(() => {
    try { const v = localStorage.getItem('revidapi-giao-dien'); if (v) return v === 'toi'; } catch { /* bỏ qua */ }
    return matchMedia('(prefers-color-scheme: dark)').matches;
  });
  useEffect(() => {
    document.documentElement.classList.toggle('dark', toi);
    document.documentElement.style.colorScheme = toi ? 'dark' : 'light';
  }, [toi]);
  return [toi, () => { const v = !toi; setToi(v); try { localStorage.setItem('revidapi-giao-dien', v ? 'toi' : 'sang'); } catch { /* bỏ qua */ } }] as const;
}

function TimNhanh({ mo, dong }: { mo: boolean; dong: () => void }) {
  const [q, setQ] = useState('');
  const [i, setI] = useState(0);
  const nav = useNavigate();
  const ds = useMemo(() => {
    const k = boDau(q.trim());
    const tat = [{ id: '', ten: 'Trang chủ · Tổng quan', ngan: 'Chỉ số hôm nay, các phân hệ', icon: 'ri-home-5-line', duongLocal: '/' }, { id: 'nap-du-lieu', ten: 'Nạp dữ liệu', ngan: 'Excel, PDF, thư mục hồ sơ, Google Sheet, Drive', icon: 'ri-upload-cloud-2-line', duongLocal: '/nap-du-lieu' }, { id: 'bo-nao', ten: 'Bộ não', ngan: 'Bản đồ tài liệu, hỏi AI theo tài liệu', icon: 'ri-brain-line', duongLocal: '/bo-nao' }, ...UNG_LOCAL];
    return tat.filter((u) => duocMo(u.id)).filter((u) => !k || boDau(u.ten + ' ' + u.ngan).includes(k));
  }, [q]);
  useEffect(() => { if (mo) { setQ(''); setI(0); } }, [mo]);
  if (!mo) return null;
  const di = (d: string) => { dong(); nav(d); };
  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] p-4 pt-[12vh]" onMouseDown={(e) => { if (e.target === e.currentTarget) dong(); }}>
      <div role="dialog" aria-modal="true" aria-label="Tìm nhanh chức năng" className="mx-auto max-w-lg rounded-2xl bg-white dark:bg-gray-900 shadow-2xl overflow-hidden border border-gray-200 dark:border-gray-700">
        <div className="flex items-center gap-2 px-4 border-b border-gray-100 dark:border-gray-800">
          <i className="ri-search-line text-gray-400" />
          <input autoFocus value={q} onChange={(e) => { setQ(e.target.value); setI(0); }} placeholder="Tìm chức năng: đơn, kho, nợ, báo giá…"
            onKeyDown={(e) => {
              if (e.key === 'Escape') dong();
              else if (e.key === 'ArrowDown') { e.preventDefault(); setI((i + 1) % Math.max(1, ds.length)); }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setI((i - 1 + ds.length) % Math.max(1, ds.length)); }
              else if (e.key === 'Enter' && ds[i]) di(ds[i].duongLocal);
            }}
            className="flex-1 h-12 bg-transparent outline-none text-sm text-gray-900 dark:text-gray-100" />
          <kbd className="text-[10px] text-gray-400 border border-gray-200 dark:border-gray-700 rounded px-1.5 py-0.5">Esc</kbd>
        </div>
        <ul className="max-h-80 overflow-y-auto p-1.5">
          {!ds.length && <li className="p-4 text-sm text-gray-500 text-center">Không thấy chức năng nào khớp.</li>}
          {ds.map((u, k) => (
            <li key={u.duongLocal}>
              <button type="button" onMouseEnter={() => setI(k)} onClick={() => di(u.duongLocal)}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left ${k === i ? 'bg-[#2f9e44]/10' : ''}`}>
                <span className={`w-8 h-8 rounded-lg grid place-items-center ${k === i ? 'bg-[#2f9e44] text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-500'}`}><i className={u.icon} /></span>
                <span className="min-w-0"><span className="block text-sm font-medium text-gray-900 dark:text-gray-100">{u.ten}</span><span className="block text-xs text-gray-500 truncate">{u.ngan}</span></span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function ThanhBen({ duong, dong }: { duong: string; dong?: () => void }) {
  const dang = (d: string) => duong === d;
  const muc = (d: string, ten: string, icon: string, phu?: ReactNode) => (
    <Link key={d} to={d} onClick={dong} aria-current={dang(d) ? 'page' : undefined}
      className={`group flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-sm transition-colors ${dang(d) ? 'bg-[#2f9e44]/10 text-[#2f9e44] font-medium' : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-gray-900 dark:hover:text-gray-50'}`}>
      <i className={`${icon} text-[17px] ${dang(d) ? '' : 'text-gray-400 group-hover:text-gray-600 dark:group-hover:text-gray-200'}`} />
      <span className="flex-1 truncate">{ten}</span>{phu}
    </Link>
  );
  // Chỉ mở nhóm đang đứng; nhóm khác gập lại một dòng cho thanh bên ngắn.
  const nhom = NHOM_LOCAL.map((n) => ({ ...n, ids: n.ids.filter(duocMo) })).filter((n) => n.ids.length);
  const dangO = nhom.find((n) => n.ids.some((id) => dang(layUng(id).duongLocal)))?.id;
  const [mo, setMo] = useState<string | undefined>(dangO);
  useEffect(() => { if (dangO) setMo(dangO); }, [dangO]);
  return (
    <nav aria-label="Chức năng" className="flex flex-col gap-0.5 p-3">
      <div className="mb-2">{muc('/', 'Tổng quan', 'ri-home-5-line')}{muc('/nap-du-lieu', 'Nạp dữ liệu', 'ri-upload-cloud-2-line')}{muc('/bo-nao', 'Bộ não', 'ri-brain-line')}</div>
      {nhom.map((n) => (
        <div key={n.id}>
          <button type="button" aria-expanded={mo === n.id} onClick={() => setMo(mo === n.id ? undefined : n.id)}
            className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm hover:bg-gray-100 dark:hover:bg-gray-800 ${dangO === n.id ? 'text-gray-900 dark:text-gray-50 font-medium' : 'text-gray-600 dark:text-gray-300'}`}>
            <i className={`${n.icon} text-[17px] text-gray-400`} />
            <span className="flex-1 text-left truncate">{n.ten}</span>
            <i className={`ri-arrow-down-s-line text-gray-400 transition-transform ${mo === n.id ? 'rotate-180' : ''}`} />
          </button>
          {mo === n.id && (
            <div className="grid gap-0.5 pl-4 pb-1">
              {n.ids.map((id) => { const u = layUng(id); return muc(u.duongLocal, u.ten, u.icon, AI_ID.has(id) ? <span className="text-[10px] px-1.5 rounded bg-violet-500/10 text-violet-600 dark:text-violet-300">AI</span> : null); })}
            </div>
          )}
        </div>
      ))}
      {/* Phòng Kỹ thuật không gắn công cụ nào — mở phòng chat công ty và gọi sẵn @Kỹ thuật, như thẻ ở trang chủ. */}
      <Link to="/" onClick={() => { try { sessionStorage.setItem('goi-phong', 'Kỹ thuật'); } catch { /* bỏ qua */ } window.dispatchEvent(new CustomEvent('goi-phong', { detail: 'Kỹ thuật' })); dong?.(); }}
        className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800">
        <i className="ri-code-s-slash-line text-[17px] text-gray-400" /><span className="flex-1 truncate">Kỹ thuật</span><span className="text-[10px] px-1.5 rounded bg-violet-500/10 text-violet-600 dark:text-violet-300">AI</span>
      </Link>
    </nav>
  );
}

export default function KhungLocal({ duong, tieuDe, mo, icon, children }: {
  duong: string; tieuDe: string; mo?: string; icon?: string; children: ReactNode; quayLai?: boolean;
}) {
  const d = duong.startsWith('/dashboard/ung-dung/') ? '/' + duong.split('/').pop() : duong;
  const [key, setKey] = useState(docKey);
  const [moKey, setMoKey] = useState(false);
  const [banDau] = useState(docKey);
  const [menu, setMenu] = useState(false);
  const [tim, setTim] = useState(false);
  const [toi, doiGiaoDien] = useGiaoDien();
  const [dongBo, setDongBo] = useState(trangThai());
  useEffect(() => theoDoi(setDongBo), []);
  const [, setQuyen] = useState(0);
  useEffect(() => { const f = () => setQuyen((x) => x + 1); addEventListener('revidapi-quyen', f); return () => removeEventListener('revidapi-quyen', f); }, []);
  const noi = !!docKetNoi();
  const ai = nguoiDung();
  const duoc = duocMo(d.slice(1));
  const [moi, setMoi] = useState(0);
  useEffect(() => { const f = (e: Event) => setMoi((x) => x + Number((e as CustomEvent).detail || 0)); addEventListener('revidapi-dong-bo', f); return () => removeEventListener('revidapi-dong-bo', f); }, []);
  const oKey = useRef<HTMLDivElement>(null);
  const luu = (k: string) => { setKey(k); try { localStorage.setItem(KHOA_KEY, k.trim()); } catch { /* bỏ qua */ } };
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setTim(true); } };
    addEventListener('keydown', f); return () => removeEventListener('keydown', f);
  }, []);
  useEffect(() => { document.title = (tieuDe ? tieuDe + ' · ' : '') + 'RevidAPI Bán hàng'; }, [tieuDe]);
  const nhom = NHOM_LOCAL.find((n) => n.ids.includes(d.slice(1)));
  const mac = /Mac|iPhone|iPad/.test(navigator.platform);

  return (
    <div className="min-h-screen bg-[#f5f7f6] dark:bg-gray-950 text-gray-800 dark:text-gray-100">
      <header className="sticky top-[env(safe-area-inset-top,0px)] z-30 h-14 bg-white/95 dark:bg-gray-900/95 backdrop-blur border-b border-gray-200/80 dark:border-gray-800 flex items-center gap-3 px-3 sm:px-4">
        <button type="button" className="lg:hidden w-9 h-9 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 grid place-items-center" aria-label="Mở menu" aria-expanded={menu} onClick={() => setMenu(true)}><i className="ri-menu-line text-lg" /></button>
        <Link to="/" className="flex items-center gap-2 shrink-0 lg:w-[13.5rem]">
          <span className="w-8 h-8 rounded-lg grid place-items-center text-white font-bold text-sm shadow-sm" style={{ background: 'linear-gradient(135deg,#2f9e44,#0f766e)' }}>R</span>
          <span className="leading-tight hidden sm:block"><span className="block font-semibold text-gray-900 dark:text-gray-50 text-sm">RevidAPI</span><span className="block text-[11px] text-gray-500">Quản lý bán hàng</span></span>
        </Link>
        <button type="button" onClick={() => setTim(true)} className="flex-1 max-w-md flex items-center gap-2 h-9 px-3 rounded-lg bg-gray-100 dark:bg-gray-800 text-sm text-gray-500 hover:bg-gray-200/70 dark:hover:bg-gray-700 text-left min-w-0">
          <i className="ri-search-line" /><span className="flex-1 truncate">Tìm nhanh chức năng…</span>
          <kbd className="hidden sm:inline text-[10px] border border-gray-300 dark:border-gray-600 rounded px-1.5 py-0.5 bg-white dark:bg-gray-900">{mac ? '⌘' : 'Ctrl'} K</kbd>
        </button>
        <div className="ml-auto flex items-center gap-1.5">
          <Link to="/ket-noi" aria-label="Kết nối máy chủ" title={dongBo.loi || (noi ? 'Đang đồng bộ với Kênh Chat' : 'Chưa kết nối máy chủ')} className={`h-9 text-sm px-2.5 rounded-lg border inline-flex items-center gap-1.5 ${!noi ? 'border-gray-200 dark:border-gray-700 text-gray-500' : dongBo.loi ? 'border-rose-400 text-rose-600' : 'border-emerald-400 text-emerald-700 dark:text-emerald-400'}`}>
            <i className="ri-plug-line" /><span className="hidden md:inline">{!noi ? 'Kết nối' : dongBo.loi ? 'Mất kết nối' : 'Đã nối'}</span></Link>
          {noi && <span title={ai.chu ? 'Chủ · toàn quyền' : `${ai.ten} · ${ai.tenBoPhan}`} className="hidden sm:inline-flex h-9 items-center gap-1.5 px-2.5 rounded-lg bg-gray-100 dark:bg-gray-800 text-sm max-w-[12rem]">
            <i className={ai.chu ? 'ri-vip-crown-2-line text-amber-600' : 'ri-user-3-line text-gray-500'} /><span className="truncate">{ai.chu ? 'Chủ' : ai.tenBoPhan}</span></span>}
          <button type="button" onClick={doiGiaoDien} aria-label={toi ? 'Chuyển giao diện sáng' : 'Chuyển giao diện tối'} className="w-9 h-9 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 grid place-items-center text-gray-500"><i className={toi ? 'ri-sun-line' : 'ri-moon-line'} /></button>
          <button type="button" aria-label="API key" aria-expanded={moKey} onClick={() => setMoKey(!moKey)} className={`h-9 text-sm px-2.5 rounded-lg border inline-flex items-center gap-1.5 ${key ? 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300' : 'border-amber-400 text-amber-700 dark:text-amber-400'}`}>
            <i className="ri-key-2-line" /><span className="hidden md:inline">{key ? 'API key' : 'Chưa có key'}</span></button>
        </div>
      </header>
      {moKey && (
        <div ref={oKey} className="sticky top-14 z-20 bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800 px-4 py-3 flex flex-wrap items-center gap-2 text-sm">
          <input type="password" value={key} onChange={(e) => luu(e.target.value)} onBlur={() => { if (key.trim() && key.trim() !== banDau) location.reload(); }} placeholder="Dán API key RevidAPI (sk_…) — chỉ cần cho các mục có nhãn AI"
            className="flex-1 min-w-0 basis-60 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950" />
          <a href="https://revidapi.com/dashboard/api-keys" target="_blank" rel="noreferrer" className="text-[#2f9e44]">Lấy key</a>
          <span className="text-xs text-gray-500 w-full">Key lưu trong trình duyệt máy này, chỉ gửi tới revidapi.com khi bấm nút AI. Đơn hàng, kho, thu chi, CRM chạy không cần key.</span>
        </div>
      )}

      <aside className="hidden lg:block fixed top-14 bottom-0 left-0 w-60 overflow-y-auto border-r border-gray-200/80 dark:border-gray-800 bg-white dark:bg-gray-900">
        <ThanhBen duong={d} />
      </aside>
      {menu && (
        <div className="lg:hidden fixed inset-0 z-40 bg-black/40" onMouseDown={(e) => { if (e.target === e.currentTarget) setMenu(false); }}>
          <aside className="w-72 max-w-[85vw] h-full overflow-y-auto bg-white dark:bg-gray-900 shadow-xl pt-[env(safe-area-inset-top,0px)]">
            <div className="flex items-center justify-between px-4 h-14 border-b border-gray-100 dark:border-gray-800"><span className="font-semibold">Chức năng</span>
              <button type="button" aria-label="Đóng menu" className="w-9 h-9 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800" onClick={() => setMenu(false)}><i className="ri-close-line text-lg" /></button></div>
            <ThanhBen duong={d} dong={() => setMenu(false)} />
          </aside>
        </div>
      )}

      <main className="lg:pl-60">
        <div className="max-w-[90rem] mx-auto px-4 sm:px-6 py-5">
          {d !== '/' && (
            <div className="mb-5">
              <nav aria-label="Vị trí" className="text-xs text-gray-500 mb-2 flex items-center gap-1">
                <Link to="/" className="hover:text-[#2f9e44]">Tổng quan</Link>{nhom && <><i className="ri-arrow-right-s-line" /><span>{nhom.ten}</span></>}
              </nav>
              <div className="flex items-start gap-3">
                {icon && <span className="w-10 h-10 rounded-xl text-white grid place-items-center shrink-0 shadow-sm" style={{ background: nhom?.nen || 'linear-gradient(135deg,#2f9e44,#0f766e)' }}><i className={`${icon} text-xl`} /></span>}
                <div className="min-w-0"><h1 className="text-xl font-semibold text-gray-900 dark:text-gray-50 [text-wrap:balance]">{tieuDe}</h1>{mo && <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5 max-w-3xl">{mo}</p>}</div>
              </div>
            </div>
          )}
          {moi > 0 && (
            <div className="mb-3 flex items-center gap-2 rounded-lg bg-sky-500/10 text-sky-800 dark:text-sky-300 px-3 py-2 text-sm" role="status">
              <i className="ri-chat-new-line" /><span className="flex-1">Có {moi.toLocaleString('vi-VN')} thay đổi mới từ chatbot hoặc máy khác.</span>
              <button type="button" className="font-medium underline" onClick={() => location.reload()}>Xem ngay</button>
            </div>
          )}
          {duoc ? <>{children}</> : (
            <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-6 max-w-xl" role="alert">
              <h2 className="font-semibold text-gray-900 dark:text-gray-50"><i className="ri-lock-2-line mr-1 text-amber-600" />Bộ phận {ai.tenBoPhan} không dùng mục này</h2>
              <p className="text-sm text-gray-500 mt-1">Cần quyền thì nhờ chủ đổi bộ phận cho tài khoản {ai.ten} ở trang Kết nối.</p>
              <Link to="/" className="inline-block mt-3 text-sm text-[#2f9e44] font-medium">Về Tổng quan</Link>
            </div>)}
        </div>
      </main>
      <TimNhanh mo={tim} dong={() => setTim(false)} />
    </div>
  );
}
