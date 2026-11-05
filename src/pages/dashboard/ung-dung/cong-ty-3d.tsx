import { useEffect, useRef, useState } from 'react';
import { dungCanh, type NguoiCanh, type TT } from './van-phong-canh';
import { Link } from 'react-router-dom';
import { hoiAI } from '../../../lib/ung-dung';
import { docTepTaiLieu, NHAN_TEP } from '../../../lib/tai-lieu';
import { useModels, ChonModel } from './CongCuAI';
import { ngCanhCongTy, type IdPhong } from '../../../local/tri-thuc';
import { docHet as docVH, ghi as ghiVH, type CongViec, type DuAn } from '../../../lib/van-hanh-db';

/** Khối code AI trả về: thu gọn, trang HTML thì xem ngay trong khung, có nút chép/tải — chủ không phải đọc code. */
function KhoiCode({ ngon, code }: { ngon: string; code: string }) {
  const html = /^html?$/i.test(ngon) || /^\s*<(!doctype|html)/i.test(code);
  const [xem, setXem] = useState(html);
  const [mo, setMo] = useState(false);
  const [chep, setChep] = useState(false);
  // Chạy trong app trên máy (/bang/): trang HTML đầy đủ tự lưu thành file và mở được ngay, khỏi chép tay.
  const [trang, setTrang] = useState<{ url: string; tep: string } | null>(null);
  const [loiLuu, setLoiLuu] = useState('');
  const local = html && location.pathname.startsWith('/bang') && /<\/html>\s*$/i.test(code);
  useEffect(() => {
    if (!local) return;
    const ten = (code.match(/<title>([^<]*)<\/title>/i)?.[1] || 'trang').trim();
    void fetch('/bang-trang', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ten, html: code }) })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status)))).then(setTrang)
      .catch((e: Error) => setLoiLuu('Chưa lưu được trang: ' + e.message + ' — cập nhật Kênh Chat bản mới.'));
  }, [local, code]);
  const tai = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([code], { type: html ? 'text/html' : 'text/plain' }));
    a.download = html ? 'trang.html' : 'code.' + (ngon || 'txt'); a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const nut = 'px-2 py-0.5 rounded border border-gray-200 dark:border-gray-700 hover:border-[#2f9e44]';
  return (
    <div className="my-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 whitespace-normal">
      <div className="flex flex-wrap items-center gap-1.5 px-2 py-1.5 text-xs text-gray-600 dark:text-gray-300">
        <i className={html ? 'ri-pages-line' : 'ri-code-s-slash-line'} />
        <span className="font-medium">{html ? 'Trang web' : 'Code ' + (ngon || '')} · {code.split('\n').length} dòng</span>
        <span className="ml-auto flex gap-1.5">
          {html && <button type="button" className={nut} onClick={() => setXem(!xem)}>{xem ? 'Ẩn bản xem' : 'Xem trang'}</button>}
          <button type="button" className={nut} onClick={() => setMo(!mo)}>{mo ? 'Ẩn code' : 'Xem code'}</button>
          <button type="button" className={nut} onClick={() => { void navigator.clipboard.writeText(code).then(() => { setChep(true); setTimeout(() => setChep(false), 1500); }); }}>{chep ? 'Đã chép' : 'Chép'}</button>
          <button type="button" className={nut} onClick={tai}>Tải về</button>
        </span>
      </div>
      {trang && <div className="flex flex-wrap items-center gap-2 px-2 py-1.5 text-xs border-t border-gray-200 dark:border-gray-700 bg-green-50 dark:bg-green-900/20">
        <i className="ri-checkbox-circle-line text-[#2f9e44]" /> Đã dựng trên máy:
        <a href={trang.url} target="_blank" rel="noreferrer" className="font-medium text-[#2f9e44] underline">Mở trang ↗</a>
        <span className="text-gray-500 font-mono break-all">{trang.tep}</span>
      </div>}
      {loiLuu && <div className="px-2 py-1 text-xs text-red-600 border-t border-gray-200 dark:border-gray-700">{loiLuu}</div>}
      {html && xem && <iframe title="Bản xem trang" sandbox="allow-scripts allow-forms" srcDoc={code} className="w-full h-80 border-t border-gray-200 dark:border-gray-700 bg-white" />}
      {mo && <pre className="max-h-72 overflow-auto border-t border-gray-200 dark:border-gray-700 p-2 text-xs font-mono whitespace-pre">{code}</pre>}
    </div>
  );
}

// Markdown gọn cho lời AI: tiêu đề, **đậm**, `mã`, trích dẫn — để khách không phải đọc ký hiệu thô.
function DongChu({ chu }: { chu: string }) {
  const nho = (t: string) => t.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((x, i) =>
    x.startsWith('**') && x.endsWith('**') && x.length > 4 ? <b key={i}>{x.slice(2, -2)}</b>
      : x.startsWith('`') && x.endsWith('`') && x.length > 2 ? <code key={i} className="px-1 rounded bg-gray-100 dark:bg-gray-800 text-[0.9em]">{x.slice(1, -1)}</code> : x);
  return <>{chu.split('\n').map((d, i, a) => {
    const h = d.match(/^(#{1,4})\s+(.*)$/);
    const end = i < a.length - 1 ? '\n' : '';
    if (h) return <span key={i} className={'block font-semibold mt-2 ' + (h[1].length <= 2 ? 'text-base' : '')}>{nho(h[2])}</span>;
    if (/^>\s?/.test(d)) return <span key={i} className="block border-l-2 border-gray-300 pl-2 text-gray-600 dark:text-gray-300">{nho(d.replace(/^>\s?/, ''))}</span>;
    if (/^\s*[-*]\s+/.test(d)) return <span key={i}>{d.match(/^\s*/)![0]}• {nho(d.replace(/^\s*[-*]\s+/, ''))}{end}</span>;
    return <span key={i}>{nho(d)}{end}</span>;
  })}</>;
}

function NoiDungTin({ chu }: { chu: string }) {
  const phan = chu.split(/```([\w-]*)\n([\s\S]*?)(?:```|$)/g);
  return <>{phan.map((p, i) => i % 3 === 0 ? (p ? <DongChu key={i} chu={p} /> : null)
    : i % 3 === 1 ? <KhoiCode key={i} ngon={p} code={phan[i + 1] ?? ''} /> : null)}</>;
}

/** Dự án gom các đầu việc phòng chat giao, để chủ duyệt trong ứng dụng Công việc. */
async function damBaoDuAn() {
  const co = (await docVH<DuAn>('duAn')).find((d) => d.ten === 'Việc từ phòng chat');
  if (co) return co.id;
  const d: DuAn = { id: crypto.randomUUID(), ten: 'Việc từ phòng chat', mau: '#2f9e44', tao: Date.now() };
  await ghiVH('duAn', d); return d.id;
}

/**
 * Công ty một người (25/10, làm lại): sơ đồ văn phòng nhìn thẳng — mỗi phòng ban một gian,
 * nhân viên AI ngồi bàn gõ việc, công cụ của phòng nằm ngay trong gian. Bỏ sàn nghiêng vì
 * các gian chồng lên nhau, khó đọc và phải bấm hai lần mới tới công cụ.
 */
const VIEC: Record<string, string[]> = {
  ban: ['Lên đơn mới', 'In báo giá', 'Kiểm kho'],
  khach: ['Trả lời inbox', 'Ghi chú khách', 'Nhắn khách cũ'],
  marketing: ['Nghiên cứu ngách', 'Dựng video top', 'Viết bài Fanpage', 'Lên lịch đăng'],
  tien: ['Ghi sổ quỹ', 'Đối soát công nợ', 'Chốt báo cáo'],
  nguoi: ['Chấm công', 'Giao việc', 'Tính lương'],
};
export type MucCT = { id: string; ten: string; ngan: string; icon: string; den: string };
type NguoiSD = { ten: string; ai: boolean; nghi?: boolean };
type Phong = { id: string; ten: string; nguoi: NguoiSD[] };
type SoDo = { chu: string; phong: Phong[]; kt?: boolean };
// Phòng Kỹ thuật không gắn công cụ nào: AI viết code, script, công thức Excel, sửa web.
const KY_THUAT: Phong = { id: 'ky-thuat', ten: 'Kỹ thuật', nguoi: [{ ten: 'AI Kỹ thuật', ai: true }] };
type Nhom = { id: string; ten: string; mo: string; icon: string; nen: string; ds: MucCT[] };

export default function CongTy3D({ nhom }: { nhom: Nhom[] }) {
  const [nhip, setNhip] = useState(0);
  useEffect(() => { const t = setInterval(() => setNhip((n) => n + 1), 2600); return () => clearInterval(t); }, []);
  const tong = nhom.reduce((s, n) => s + n.ds.length, 0);
  // Sơ đồ do chủ tự sửa (tên phòng, nhân viên người/AI, phòng thêm) — lưu ở trình duyệt này.
  const KHOA = 'revidapi-so-do-cong-ty';
  const macDinh = (): SoDo => ({ chu: 'Bạn (chủ)', phong: [...nhom.map((n) => ({ id: n.id, ten: n.ten, nguoi: [{ ten: 'AI ' + n.ten, ai: true }] })), KY_THUAT], kt: true });
  const [soDo, datSoDo] = useState<SoDo>(() => { try { const x = JSON.parse(localStorage.getItem(KHOA) || 'null'); if (x?.phong) return x.kt ? x : { ...x, phong: [...x.phong, KY_THUAT], kt: true }; } catch { /* bỏ qua */ } return macDinh(); });
  const luu = (x: SoDo) => { datSoDo(x); try { localStorage.setItem(KHOA, JSON.stringify(x)); } catch { /* bỏ qua */ } };
  // Phòng có công cụ mà sơ đồ chưa có (bản mới thêm phòng) thì vẫn hiện.
  const phong = [...soDo.phong, ...nhom.filter((n) => !soDo.phong.some((p) => p.id === n.id)).map((n) => ({ id: n.id, ten: n.ten, nguoi: [{ ten: 'AI ' + n.ten, ai: true }] }))];
  const [sua, setSua] = useState(false);
  // Sàn 3D thật (three.js, cùng cảnh với Văn phòng 3D). Bấm người → cuộn tới phòng đó.
  const san = useRef<HTMLDivElement>(null);
  const canh = useRef<ReturnType<typeof dungCanh> | null>(null);
  const dsCanh = (k: number): NguoiCanh[] => [
    { id: 'chu|0', ten: soDo.chu || 'Chủ', ai: false, khu: 'Điều hành', tt: 'duyet' },
    ...phong.flatMap((p, i) => p.nguoi.map((g, j): NguoiCanh => ({ id: p.id + '|' + j, ten: g.ten, ai: g.ai, khu: p.ten || 'Phòng', tt: g.nghi ? 'ranh' : (['lam', 'lam', 'cho', 'duyet'] as TT[])[(k + i + j) % 4] }))),
  ];
  const khoa = JSON.stringify([soDo.chu, phong.map((p) => [p.ten, p.nguoi])]);
  useEffect(() => {
    const el = san.current; if (!el) return;
    const c = dungCanh(el, dsCanh(0), (id) => document.getElementById('phong-' + id.split('|')[0])?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
    canh.current = c; c.capNhat(dsCanh(0));
    return () => { c.huy(); canh.current = null; };
  }, [khoa]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { canh.current?.capNhat(dsCanh(nhip)); }, [nhip]); // eslint-disable-line react-hooks/exhaustive-deps
  const doiPhong = (id: string, f: (p: Phong) => Phong | null) => luu({ ...soDo, phong: phong.map((p) => p.id === id ? f(p) : p).filter((p): p is Phong => !!p) });
  return (
    <div>
      <style>{`
        @keyframes ct-go{0%,100%{transform:translateY(0)}50%{transform:translateY(-2px)}}
        @keyframes ct-go-phim{0%,100%{transform:scaleX(.35)}50%{transform:scaleX(1)}}
        @keyframes ct-hien{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}
        @media (prefers-reduced-motion:reduce){.ct-anim{animation:none!important}}
      `}</style>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mb-3 text-sm">
        <span className="inline-flex items-center gap-1.5 font-medium text-gray-800 dark:text-gray-100">
          <span className="w-2 h-2 rounded-full bg-[#2f9e44] ct-anim" style={{ animation: 'ct-go-phim 1.6s infinite' }} />
          Công ty của bạn đang làm việc
        </span>
        <span className="text-gray-500 dark:text-gray-400">{phong.length} phòng · {phong.reduce((s, p) => s + p.nguoi.length, 1)} người · {tong} công cụ</span>
        <button type="button" onClick={() => setSua(!sua)} className="ml-auto h-8 px-3 rounded-lg border border-gray-200 dark:border-gray-700 text-sm text-gray-700 dark:text-gray-200 hover:border-[#2f9e44]">
          <i className={(sua ? 'ri-check-line' : 'ri-edit-2-line') + ' mr-1'} />{sua ? 'Xong' : 'Sửa sơ đồ'}</button>
      </div>
      {sua && <SuaSoDo soDo={{ ...soDo, phong }} coCongCu={new Set(nhom.map((n) => n.id))} doiChu={(chu) => luu({ ...soDo, phong, chu })} doiPhong={doiPhong}
        themPhong={() => luu({ ...soDo, phong: [...phong, { id: 'tu-' + Date.now().toString(36), ten: 'Phòng mới', nguoi: [{ ten: 'Nhân viên 1', ai: false }] }] })}
        macDinh={() => { try { localStorage.removeItem(KHOA); } catch { /* bỏ qua */ } datSoDo(macDinh()); }} />}
      <div ref={san} className="relative overflow-hidden rounded-2xl select-none mb-4" style={{ height: 'clamp(280px, 45vw, 440px)', background: '#0b1020' }}>
        <span className="absolute left-3 top-2 z-10 text-[11px] text-white/60 pointer-events-none">Kéo xoay · cuộn phóng · bấm nhân viên để tới phòng</span>
      </div>
      <div className={'grid gap-4 grid-cols-1 sm:grid-cols-2 ' + (nhom.length === 4 ? 'xl:grid-cols-4' : 'lg:grid-cols-3')}>
        {nhom.map((n, i) => {
          const viec = VIEC[n.id] || ['Đang làm việc'];
          return (
            <section key={n.id} id={'phong-' + n.id} className="scroll-mt-24 rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 overflow-hidden flex flex-col">
              {/* gian phòng: tường, cửa sổ, bàn, nhân viên AI */}
              <div className="relative h-28 overflow-hidden" style={{ background: n.nen }}>
                <div className="absolute inset-x-0 bottom-0 h-9 bg-black/15" />
                <div className="absolute left-4 top-3 w-12 h-8 rounded border-2 border-white/40 bg-white/10" />
                <div className="absolute right-4 top-3 text-white/90 text-2xl"><i className={n.icon} /></div>
                <div className="absolute left-1/2 bottom-5 -ml-14 flex items-end gap-2">
                  {/* nhân viên */}
                  <span className="ct-anim flex flex-col items-center" style={{ animation: 'ct-go 1.1s infinite', animationDelay: i * 0.2 + 's' }}>
                    <span className="w-5 h-5 rounded-full bg-white grid place-items-center text-[11px] text-gray-700 shadow"><i className="ri-robot-2-line" /></span>
                    <span className="w-7 h-5 -mt-0.5 rounded-t-lg bg-white/90" />
                  </span>
                  {/* bàn + màn hình đang gõ */}
                  <span className="relative w-16 h-3 rounded-sm bg-amber-950/60">
                    <span className="absolute left-3 -top-8 w-10 h-7 rounded bg-slate-900/80 border border-white/30 p-1 flex flex-col gap-1">
                      <span className="ct-anim block h-0.5 bg-cyan-300 origin-left" style={{ animation: 'ct-go-phim 1.3s infinite', animationDelay: i * 0.25 + 's' }} />
                      <span className="ct-anim block h-0.5 w-2/3 bg-cyan-300/70 origin-left" style={{ animation: 'ct-go-phim 1.7s infinite' }} />
                    </span>
                  </span>
                </div>
                <span key={nhip} className="ct-anim absolute left-1/2 top-3 -translate-x-1/2 whitespace-nowrap rounded-full bg-white/95 px-2.5 py-0.5 text-[11px] text-gray-800 shadow"
                  style={{ animation: 'ct-hien .4s ease-out' }}>{viec[(nhip + i) % viec.length]}…</span>
              </div>
              <div className="px-4 pt-3 pb-1">
                <h3 className="font-semibold text-gray-900 dark:text-gray-50">{phong.find((p) => p.id === n.id)?.ten || n.ten}</h3>
                <p className="text-xs text-gray-500 dark:text-gray-400">{n.mo}</p>
              </div>
              <ul className="p-2 pt-1 flex flex-col">
                {n.ds.map((u) => (
                  <li key={u.id}>
                    <Link to={u.den} title={u.ngan}
                      className="group flex items-center gap-2.5 rounded-lg px-2 py-2 hover:bg-gray-50 dark:hover:bg-gray-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2f9e44]">
                      <span className="w-8 h-8 rounded-lg bg-[#2f9e44]/10 text-[#2f9e44] grid place-items-center shrink-0"><i className={u.icon} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-gray-900 dark:text-gray-100 truncate">{u.ten}</span>
                        <span className="block text-xs text-gray-500 dark:text-gray-400 truncate">{u.ngan}</span>
                      </span>
                      <i className="ri-arrow-right-s-line text-gray-400 group-hover:text-[#2f9e44]" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
        {phong.filter((p) => !nhom.some((n) => n.id === p.id)).map((p) => (
          <section key={p.id} id={'phong-' + p.id} className="scroll-mt-24 rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 overflow-hidden flex flex-col">
            <div className="relative h-28 overflow-hidden grid place-items-center" style={{ background: p.id === 'ky-thuat' ? 'linear-gradient(135deg,#334155,#0f766e)' : 'linear-gradient(135deg,#475569,#64748b)' }}>
              <i className={(p.id === 'ky-thuat' ? 'ri-code-s-slash-line' : 'ri-door-open-line') + ' text-white/90 text-4xl'} />
            </div>
            <div className="px-4 pt-3 pb-1">
              <h3 className="font-semibold text-gray-900 dark:text-gray-50">{p.ten}</h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">{p.id === 'ky-thuat' ? 'Viết code, script, công thức Excel, sửa website' : 'Phòng bạn tự thêm'}</p>
            </div>
            <ul className="p-2 pt-1 flex flex-col">
              {p.nguoi.map((g, j) => (
                <li key={j} className="flex items-center gap-2.5 px-2 py-2 text-sm text-gray-800 dark:text-gray-100">
                  <span className="w-8 h-8 rounded-lg bg-[#2f9e44]/10 text-[#2f9e44] grid place-items-center shrink-0"><i className={g.ai ? 'ri-robot-2-line' : 'ri-user-line'} /></span>
                  <span className="flex-1 truncate">{g.ten}</span>{g.nghi && <span className="text-xs text-amber-600">nghỉ</span>}
                </li>
              ))}
              <li><button type="button" onClick={() => window.dispatchEvent(new CustomEvent('goi-phong', { detail: p.ten }))}
                className="w-full flex items-center gap-2.5 rounded-lg px-2 py-2 text-sm text-[#2f9e44] hover:bg-gray-50 dark:hover:bg-gray-800"><i className="ri-chat-3-line" /> Giao việc cho phòng này</button></li>
            </ul>
          </section>
        ))}
      </div>
      <PhongChat phong={phong} chu={soDo.chu || 'Chủ'} />
    </div>
  );
}

/** Bảng sửa sơ đồ: đổi tên phòng, thêm/xoá người hoặc nhân viên AI, thêm phòng tự đặt. */
function SuaSoDo({ soDo, coCongCu, doiChu, doiPhong, themPhong, macDinh }: {
  soDo: SoDo; coCongCu: Set<string>; doiChu: (t: string) => void; doiPhong: (id: string, f: (p: Phong) => Phong | null) => void; themPhong: () => void; macDinh: () => void;
}) {
  const o = 'h-8 px-2 rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-sm text-gray-900 dark:text-gray-100';
  return (
    <div className="mb-4 rounded-2xl border border-[#2f9e44]/40 bg-white dark:bg-gray-900 p-4">
      <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-200 mb-3">Chủ công ty
        <input className={o} value={soDo.chu} onChange={(e) => doiChu(e.target.value)} /></label>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {soDo.phong.map((p) => (
          <div key={p.id} className="rounded-xl border border-gray-200 dark:border-gray-700 p-3">
            <div className="flex gap-2">
              <input className={o + ' flex-1 min-w-0 font-medium'} value={p.ten} aria-label="Tên phòng" onChange={(e) => doiPhong(p.id, (x) => ({ ...x, ten: e.target.value }))} />
              {!coCongCu.has(p.id) && <button type="button" title="Xoá phòng" onClick={() => doiPhong(p.id, () => null)} className="w-8 text-gray-400 hover:text-red-500"><i className="ri-delete-bin-line" /></button>}
            </div>
            <ul className="mt-2 flex flex-col gap-1.5">
              {p.nguoi.map((g, j) => (
                <li key={j} className="flex gap-1.5 items-center">
                  <button type="button" title={g.ai ? 'Nhân viên AI — bấm để đổi thành người' : 'Người — bấm để đổi thành AI'}
                    onClick={() => doiPhong(p.id, (x) => ({ ...x, nguoi: x.nguoi.map((y, k) => k === j ? { ...y, ai: !y.ai } : y) }))}
                    className={'w-8 h-8 shrink-0 rounded-md grid place-items-center ' + (g.ai ? 'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300' : 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300')}>
                    <i className={g.ai ? 'ri-robot-2-line' : 'ri-user-line'} /></button>
                  <input className={o + ' flex-1 min-w-0'} value={g.ten} aria-label="Tên nhân viên" onChange={(e) => doiPhong(p.id, (x) => ({ ...x, nguoi: x.nguoi.map((y, k) => k === j ? { ...y, ten: e.target.value } : y) }))} />
                  <button type="button" title={g.nghi ? 'Đang nghỉ — bấm để đi làm lại' : 'Cho nghỉ (không nhận việc, giữ chỗ)'}
                    onClick={() => doiPhong(p.id, (x) => ({ ...x, nguoi: x.nguoi.map((y, k) => k === j ? { ...y, nghi: !y.nghi } : y) }))}
                    className={'h-8 px-1.5 shrink-0 rounded-md text-xs ' + (g.nghi ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' : 'text-gray-400 hover:text-amber-600')}>
                    <i className="ri-cup-line" />{g.nghi ? ' Nghỉ' : ''}</button>
                  <button type="button" title="Xoá" onClick={() => doiPhong(p.id, (x) => ({ ...x, nguoi: x.nguoi.filter((_, k) => k !== j) }))} className="w-6 text-gray-400 hover:text-red-500"><i className="ri-close-line" /></button>
                </li>
              ))}
            </ul>
            <div className="mt-2 flex gap-3 text-xs">
              <button type="button" onClick={() => doiPhong(p.id, (x) => ({ ...x, nguoi: [...x.nguoi, { ten: 'Nhân viên ' + (x.nguoi.length + 1), ai: false }] }))} className="text-[#2f9e44] hover:underline"><i className="ri-user-add-line" /> Thêm người</button>
              <button type="button" onClick={() => doiPhong(p.id, (x) => ({ ...x, nguoi: [...x.nguoi, { ten: 'AI ' + x.ten, ai: true }] }))} className="text-violet-600 dark:text-violet-300 hover:underline"><i className="ri-robot-2-line" /> Thêm AI</button>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3 flex gap-3 text-sm">
        <button type="button" onClick={themPhong} className="h-8 px-3 rounded-lg bg-[#2f9e44] hover:bg-[#278a3a] text-white"><i className="ri-add-line" /> Thêm phòng</button>
        <button type="button" onClick={macDinh} className="h-8 px-3 rounded-lg text-gray-500 hover:text-gray-800 dark:hover:text-gray-200">Về mặc định</button>
      </div>
    </div>
  );
}

type TinNB = { ai: string; phong: string; chu: string; ai_la: boolean; luc: number; tep?: string[] };
type TepNB = { ten: string; chu: string };
/**
 * Phòng chat nội bộ: chủ giao việc, các nhân viên AI trong sơ đồ lần lượt trả lời theo vai phòng mình
 * (giống Phòng AI của RevidAPI Code). Gõ @Tên phòng để chỉ gọi phòng đó. Lịch sử lưu ở trình duyệt.
 */
function PhongChat({ phong, chu }: { phong: Phong[]; chu: string }) {
  const KHOA = 'revidapi-chat-noi-bo';
  const md = useModels();
  const [tin, datTin] = useState<TinNB[]>(() => { try { return JSON.parse(localStorage.getItem(KHOA) || '[]'); } catch { return []; } });
  const [o, setO] = useState('');
  const [dang, setDang] = useState('');
  const [loi, setLoi] = useState('');
  // Tệp đã gửi vào phòng: cả nhóm cùng đọc. Mỗi tệp cắt 15k ký tự, cả kho tối đa 6 tệp gần nhất.
  const KHOA_TEP = 'revidapi-chat-noi-bo-tep';
  const [kho, datKho] = useState<TepNB[]>(() => { try { return JSON.parse(localStorage.getItem(KHOA_TEP) || '[]'); } catch { return []; } });
  const [cho, setCho] = useState<TepNB[]>([]);
  const [docTep, setDocTep] = useState(false);
  const chonTep = async (ds: FileList | null) => {
    if (!ds?.length) return; setDocTep(true); setLoi('');
    const moi: TepNB[] = [];
    for (const f of Array.from(ds)) {
      try { const t = await docTepTaiLieu(f); moi.push({ ten: f.name, chu: t.trang.join('\n\n').slice(0, 15000) }); }
      catch (e) { setLoi(e instanceof Error ? e.message : String(e)); }
    }
    setCho((x) => [...x, ...moi]); setDocTep(false);
  };
  const cuoi = useRef<HTMLDivElement>(null);
  const ghi = (x: TinNB[]) => { datTin(x); try { localStorage.setItem(KHOA, JSON.stringify(x.slice(-80))); } catch { /* bỏ qua */ } };
  useEffect(() => { cuoi.current?.scrollIntoView({ block: 'nearest' }); }, [tin, dang]);
  useEffect(() => {
    const nghe = (e: Event) => { setO('@' + (e as CustomEvent<string>).detail + ' '); document.getElementById('phong-chat-noi-bo')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
    window.addEventListener('goi-phong', nghe);
    // Thanh bên gọi phòng từ trang khác: chờ trang chủ dựng xong rồi mới cuộn tới.
    try { const g = sessionStorage.getItem('goi-phong'); if (g) { sessionStorage.removeItem('goi-phong'); setTimeout(() => nghe(new CustomEvent('goi-phong', { detail: g })), 300); } } catch { /* bỏ qua */ }
    return () => window.removeEventListener('goi-phong', nghe);
  }, []);
  const nhanVienAI = phong.flatMap((p) => p.nguoi.filter((g) => g.ai && !g.nghi).map((g) => ({ ten: g.ten, phong: p.ten, kt: p.id === 'ky-thuat' })));
  const dung = useRef<AbortController | null>(null);
  const [dangChu, setDangChu] = useState('');

  const gui = async () => {
    const cau = o.trim() || (cho.length ? 'Mọi người đọc tệp đính kèm và cho ý kiến theo phần việc của phòng mình.' : '');
    if (!cau || dang || !md.model) return;
    setO(''); setLoi('');
    const khoMoi = [...kho.filter((k) => !cho.some((c) => c.ten === k.ten)), ...cho].slice(-6);
    datKho(khoMoi); try { localStorage.setItem(KHOA_TEP, JSON.stringify(khoMoi)); } catch { /* đầy bộ nhớ thì chỉ giữ trong phiên */ }
    const tenTep = cho.map((c) => c.ten); setCho([]);
    const taiLieu = khoMoi.length ? '\n\nTài liệu cả phòng đang xem:\n' + khoMoi.map((k) => `--- ${k.ten} ---\n${k.chu}`).join('\n\n') : '';
    let ds: TinNB[] = [...tin, { ai: chu, phong: 'Điều hành', chu: cau, ai_la: false, luc: Date.now(), ...(tenTep.length ? { tep: tenTep } : {}) }];
    ghi(ds);
    const goi = phong.filter((p) => cau.toLowerCase().includes('@' + p.ten.toLowerCase()));
    const ai = (goi.length ? nhanVienAI.filter((n) => goi.some((p) => p.ten === n.phong)) : nhanVienAI).slice(0, 6);
    if (!ai.length) { setLoi(goi.length ? 'Phòng này không có nhân viên AI đang làm (có thể đang cho nghỉ).' : 'Không có nhân viên AI nào đang làm — bấm "Sửa sơ đồ" để thêm hoặc gọi đi làm lại.'); return; }
    const idPhong = (ten: string) => phong.find((p) => p.ten === ten)?.id as IdPhong | undefined;
    const noi = (t: TinNB) => { ds = [...ds, t]; ghi(ds); };
    const chay = async (ten: string, he: string, hoi: string) => {
      setDang(ten + ' đang làm…'); setDangChu('');
      const ac = new AbortController(); dung.current = ac;
      const han = setTimeout(() => ac.abort('het-gio'), 180000);
      try { return (await hoiAI(md.model, [{ role: 'system', content: he }, { role: 'user', content: hoi }], ac.signal, setDangChu)).replace(/<think>[\s\S]*?<\/think>/g, '').trim(); }
      catch (e) { if (ac.signal.aborted) throw new Error(ac.signal.reason === 'het-gio' ? ten + ' làm quá 3 phút nên đã dừng — thử model nhanh hơn.' : 'Đã dừng.'); throw e; }
      finally { clearTimeout(han); }
    };
    try {
      const ngChung = await ngCanhCongTy(cau);
      const ngu = () => ds.slice(-14).map((t) => `${t.ai} (${t.phong}): ${t.chu.slice(0, 1500)}${t.tep ? ' [gửi tệp: ' + t.tep.join(', ') + ']' : ''}`).join('\n');
      // 1) Điều phối: chia việc thành đầu việc cho từng phòng, ghi vào ứng dụng Công việc để theo dõi.
      let viec: { phong: string; viec: string }[] = ai.map((n) => ({ phong: n.phong, viec: cau }));
      if (ai.length > 1) {
        const ra = await chay('Điều phối', `Bạn là trưởng điều phối của công ty. Đọc yêu cầu của chủ, tài liệu và số liệu công ty, rồi chia thành đầu việc cụ thể cho các phòng: ${ai.map((n) => n.phong).join(', ')}. Chỉ giao cho phòng thật sự cần làm (có thể 1–4 phòng). Việc làm/sửa/mở trang web, landing page, app, code thì giao cho phòng Kỹ thuật làm ra file chạy được. Mỗi đầu việc là việc làm ra sản phẩm (văn bản, bảng, code, kế hoạch), không phải "chờ chủ cung cấp". Trả về DUY NHẤT JSON dạng [{"phong":"tên phòng","viec":"mô tả 1-2 câu"}].`,
          `Yêu cầu của chủ: ${cau}\n\nCuộc trò chuyện gần đây:\n${ngu()}\n\n${ngChung.chu}${taiLieu}`);
        // Tên phòng model trả có thể lệch hoa/thường, dấu cách; không đọc được thì giao MỘT phòng hợp nhất, không dồn cho cả công ty.
        const chuan = (s: string) => s.toLowerCase().normalize('NFC').replace(/\s+/g, ' ').trim();
        const timPhong = (p: string) => ai.find((n) => chuan(n.phong) === chuan(p)) ?? ai.find((n) => chuan(p).includes(chuan(n.phong)) || chuan(n.phong).includes(chuan(p)));
        let hop: { phong: string; viec: string }[] = [];
        try { const j = JSON.parse(ra.slice(ra.indexOf('['), ra.lastIndexOf(']') + 1)) as { phong: string; viec: string }[]; hop = j.flatMap((x) => { const n = x?.viec ? timPhong(String(x.phong || '')) : undefined; return n ? [{ phong: n.phong, viec: String(x.viec) }] : []; }).filter((x, i, a) => a.findIndex((y) => y.phong === x.phong) === i).slice(0, 4); } catch { /* xuống phương án dưới */ }
        if (!hop.length) {
          const c = chuan(cau);
          const tu: [RegExp, string][] = [[/web|code|app|lỗi|kỹ thuật|ky thuat|trang|server|api/, 'kỹ thuật'], [/bán|đơn|giá|chốt/, 'bán hàng'], [/khách|chăm sóc|khiếu nại/, 'khách hàng'], [/quảng cáo|marketing|bài đăng|nội dung|fanpage/, 'marketing'], [/tiền|báo cáo|doanh thu|chi phí|thuế/, 'tiền'], [/nhân sự|tuyển|lương|việc/, 'nhân sự']];
          const k = tu.find(([r]) => r.test(c));
          const n = (k && ai.find((x) => chuan(x.phong).includes(k[1]))) || ai[0];
          hop = [{ phong: n.phong, viec: cau }];
        }
        viec = hop;
        noi({ ai: 'Điều phối', phong: 'Điều hành', chu: 'Phân công:\n' + viec.map((v) => `• ${v.phong}: ${v.viec}`).join('\n'), ai_la: true, luc: Date.now() });
      }
      const duAn = await damBaoDuAn();
      const han = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
      // 2) Từng phòng làm đúng đầu việc của mình, đọc tài liệu của phòng + kết quả phòng trước.
      for (const v of viec) {
        const n = ai.find((x) => x.phong === v.phong)!;
        const cv: CongViec = { id: crypto.randomUUID(), duAnId: duAn, ten: `[${v.phong}] ${v.viec}`.slice(0, 160), moTa: 'Từ phòng chat: ' + cau, nguoiId: '', han, uuTien: 'vua', tt: 'dang-lam', tao: Date.now() };
        await ghiVH('congViec', cv);
        const ng = await ngCanhCongTy(cau + ' ' + v.viec, idPhong(v.phong));
        const tl = await chay(n.ten, `Bạn là ${n.ten}, nhân viên phòng "${n.phong}" của công ty; chủ là ${chu}. Bạn được giao một đầu việc và phải LÀM RA KẾT QUẢ ngay trong câu trả lời (bản nháp hoàn chỉnh, bảng, danh sách, kế hoạch có số liệu${n.kt ? ', code đầy đủ chạy được trong khối \`\`\`. Việc liên quan trang web/landing page thì PHẢI trả MỘT file HTML hoàn chỉnh (CSS, JS nhúng sẵn, nội dung thật của công ty) trong khối \`\`\`html — hệ thống tự dựng thành trang mở được ngay; đừng chỉ mô tả hay liệt kê bước' : ''}). Dùng tài liệu và số liệu công ty được cung cấp — tên sản phẩm, giá, khách, chính sách thật — và ghi nguồn dạng (tên tài liệu). Thông tin nào còn thiếu thì tự giả định hợp lý, ghi rõ "Giả định:" và vẫn làm xong; tuyệt đối không trả lời kiểu "cần chủ cung cấp… rồi tôi làm trong hôm nay". Không lặp lại việc phòng khác đã làm; tận dụng kết quả của họ. Trả lời tiếng Việt, gọn, đi thẳng vào sản phẩm.`,
          `Đầu việc của bạn: ${v.viec}\nYêu cầu gốc của chủ: ${cau}\n\nCuộc trò chuyện (gồm kết quả các phòng trước):\n${ngu()}\n\n${ng.chu}${taiLieu}`);
        noi({ ai: n.ten, phong: n.phong, chu: (tl || '(không trả lời)') + (ng.nguon.length ? '\n\n📎 Đã đọc: ' + ng.nguon.join(', ') : ''), ai_la: true, luc: Date.now() });
        await ghiVH('congViec', { ...cv, tt: tl ? 'cho-duyet' : 'can-lam', moTa: cv.moTa + '\n\n— Kết quả —\n' + tl });
      }
      noi({ ai: 'Điều phối', phong: 'Điều hành', chu: `Xong ${viec.length} đầu việc, đã ghi vào Công việc (dự án "Việc từ phòng chat") ở trạng thái Chờ duyệt.`, ai_la: true, luc: Date.now() });
    } catch (e) { setLoi(e instanceof Error ? e.message : String(e)); }
    dung.current = null; setDang(''); setDangChu('');
  };

  return (
    <section id="phong-chat-noi-bo" className="mt-6 rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900">
      <header className="flex flex-wrap items-center gap-3 px-4 py-3 border-b border-gray-100 dark:border-gray-800">
        <i className="ri-team-line text-[#2f9e44] text-lg" />
        <div className="min-w-0">
          <h3 className="font-semibold text-gray-900 dark:text-gray-50">Phòng chat nội bộ</h3>
          <p className="text-xs text-gray-500 dark:text-gray-400">Giao việc cho cả công ty — {nhanVienAI.length} nhân viên AI trả lời theo vai phòng mình. Gõ @tên phòng để gọi riêng.</p>
        </div>
        <div className="ml-auto flex items-end gap-2">
          <ChonModel {...md} />
          {tin.length > 0 && <button type="button" onClick={() => { ghi([]); datKho([]); try { localStorage.removeItem(KHOA_TEP); } catch { /* bỏ qua */ } }} className="h-9 px-2 text-xs text-gray-500 hover:text-red-500">Xoá lịch sử</button>}
        </div>
      </header>
      <div className="max-h-[420px] overflow-y-auto px-4 py-3 flex flex-col gap-3">
        {!tin.length && <p className="text-sm text-gray-500 dark:text-gray-400">Ví dụ: “Tuần sau ra mắt bánh mới, mỗi phòng chuẩn bị gì?” hoặc “@Marketing viết 3 ý tưởng bài đăng”.</p>}
        {tin.map((t, i) => (
          <div key={i} className={'flex gap-2 ' + (t.ai_la ? '' : 'flex-row-reverse')}>
            <span className={'w-8 h-8 shrink-0 rounded-full grid place-items-center ' + (t.ai_la ? 'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300' : 'bg-[#2f9e44] text-white')}>
              <i className={t.ai_la ? 'ri-robot-2-line' : 'ri-user-line'} /></span>
            <div className={'max-w-[80%] rounded-xl px-3 py-2 text-sm whitespace-pre-wrap ' + (t.ai_la ? 'bg-gray-50 dark:bg-gray-800 text-gray-800 dark:text-gray-100' : 'bg-[#2f9e44]/10 text-gray-900 dark:text-gray-50')}>
              <div className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-0.5">{t.ai} · {t.phong}</div><NoiDungTin chu={t.chu} />
              {t.tep?.map((n) => <div key={n} className="mt-1 text-xs text-[#2f9e44]"><i className="ri-attachment-2" /> {n}</div>)}
            </div>
          </div>
        ))}
        {dang && (
          <div className="flex gap-2">
            <span className="w-8 h-8 shrink-0 rounded-full grid place-items-center bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300"><i className="ri-robot-2-line" /></span>
            <div className="max-w-[80%] rounded-xl px-3 py-2 text-sm whitespace-pre-wrap bg-gray-50 dark:bg-gray-800 text-gray-800 dark:text-gray-100">
              <div className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-0.5 flex gap-2 items-center"><span className="animate-pulse">{dang}</span>
                <button type="button" onClick={() => dung.current?.abort('tay')} className="text-red-500 hover:underline">Dừng</button></div>
              {dangChu.replace(/<think>[\s\S]*?(<\/think>|$)/g, '').trim() || <span className="text-gray-400">đang nghĩ…</span>}
            </div>
          </div>
        )}
        {loi && <p className="text-sm text-red-600">{loi}</p>}
        <div ref={cuoi} />
      </div>
      <form className="flex gap-2 p-3 border-t border-gray-100 dark:border-gray-800" onSubmit={(e) => { e.preventDefault(); void gui(); }}>
        <div className="flex-1 min-w-0">
          <input value={o} onChange={(e) => setO(e.target.value)} placeholder="Nhắn cả công ty…" className="w-full h-10 px-3 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-sm text-gray-900 dark:text-gray-100" />
          {(cho.length > 0 || docTep) && <div className="mt-1.5 flex flex-wrap gap-1.5">
            {cho.map((c, i) => <span key={i} className="text-xs px-2 py-0.5 rounded-md bg-[#2f9e44]/10 text-gray-700 dark:text-gray-200"><i className="ri-file-text-line" /> {c.ten}
              <button type="button" aria-label="Bỏ tệp" onClick={() => setCho((x) => x.filter((_, k) => k !== i))} className="ml-1 text-gray-400 hover:text-red-500">×</button></span>)}
            {docTep && <span className="text-xs text-gray-500 animate-pulse">Đang đọc tệp…</span>}
          </div>}
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {phong.map((p) => <button key={p.id} type="button" onClick={() => setO((x) => (x.includes('@' + p.ten) ? x : '@' + p.ten + ' ' + x))} className="text-xs px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-[#2f9e44]/15">@{p.ten}</button>)}
          </div>
        </div>
        <label title="Đính kèm Excel, PDF, Word, PowerPoint, OpenDocument, csv, txt…" className="h-10 w-10 shrink-0 grid place-items-center rounded-lg border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:border-[#2f9e44] cursor-pointer">
          <i className="ri-attachment-2" /><input type="file" multiple accept={NHAN_TEP} className="hidden" onChange={(e) => { void chonTep(e.target.files); e.target.value = ''; }} /></label>
        <button type="submit" disabled={!!dang || docTep || (!o.trim() && !cho.length)} className="h-10 px-4 rounded-lg bg-[#2f9e44] hover:bg-[#278a3a] text-white text-sm disabled:opacity-50"><i className="ri-send-plane-2-line" /> Gửi</button>
      </form>
    </section>
  );
}
