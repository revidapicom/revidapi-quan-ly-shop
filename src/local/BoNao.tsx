import { useEffect, useMemo, useRef, useState } from 'react';
import { docHet, type TaiLieu } from '../lib/van-hanh-db';
import { docHet as docErp, type SanPham, type DonHang } from '../lib/erp-db';
import { docHet as docCrm, type LienHe } from '../lib/crm-db';
import { useAI, ChonModelAI } from '../pages/dashboard/ung-dung/ai-van-hanh';
import ChuMarkdown from '../pages/dashboard/components/ChuMarkdown';
import { PHONG, NOI_PHONG, phongCua, tinhSoLieu, chuSoLieu, timDoan, tuKhoa, bo, vnd, HOI_SO_LIEU, type IdPhong, type SoLieu, type Doan } from './tri-thuc';

/** Bộ não: sơ đồ phòng ban ↔ tài liệu ↔ số liệu bán hàng, hỏi đáp CHỈ dựa trên đúng những thứ đã nạp. */

type Nut = { id: string; ten: string; loai: 'goc' | 'pb' | 'tl' | 'sl'; mau: string; r: number; x: number; y: number; vx: number; vy: number; tl?: TaiLieu; ghiChu?: string };
function dungNut(ds: TaiLieu[], s: SoLieu | null) {
  const nut: Nut[] = [], canh: [string, string, number][] = [];
  const them = (n: Omit<Nut, 'x' | 'y' | 'vx' | 'vy'>, goc = 0, ban = 0) =>
    nut.push({ ...n, x: Math.cos(goc) * ban + (Math.random() - 0.5) * 20, y: Math.sin(goc) * ban + (Math.random() - 0.5) * 20, vx: 0, vy: 0 });
  them({ id: 'goc', ten: 'BỘ NÃO', loai: 'goc', mau: '#f9fafb', r: 24 });
  PHONG.forEach((p, i) => { them({ id: p.id, ten: p.ten, loai: 'pb', mau: p.mau, r: 14 }, (i / PHONG.length) * 6.283, 160); canh.push(['goc', p.id, 1]); });
  for (const [a, b] of NOI_PHONG) canh.push([a, b, 2]);
  const mauP = new Map(PHONG.map((p) => [p.id as string, p.mau]));
  const tl = ds.slice(0, 160);
  tl.forEach((t) => { const p = phongCua(t); const i = PHONG.findIndex((x) => x.id === p); them({ id: 'tl:' + t.id, ten: t.ten, loai: 'tl', mau: mauP.get(p)!, r: 5, tl: t }, (i / PHONG.length) * 6.283, 300); canh.push([p, 'tl:' + t.id, 0]); });
  // Hai tài liệu chung ≥3 từ khoá đặc trưng thì nối (kiểu liên kết Obsidian, tự tính từ nội dung).
  const dac = tl.map((t) => {
    const dem = new Map<string, number>();
    for (const w of tuKhoa(t.ten + ' ' + t.noiDung.slice(0, 20000))) dem.set(w, (dem.get(w) || 0) + 1);
    return new Set([...dem.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map((e) => e[0]));
  });
  for (let a = 0; a < tl.length; a++) for (let b = a + 1; b < tl.length; b++) {
    let n = 0; for (const w of dac[a]) if (dac[b].has(w)) n++;
    if (n >= 3) canh.push(['tl:' + tl[a].id, 'tl:' + tl[b].id, 3]);
  }
  if (s) {
    const sl = (id: string, ten: string, phong: IdPhong[], ghiChu: string) => { const i = PHONG.findIndex((x) => x.id === phong[0]); them({ id, ten, loai: 'sl', mau: '#e5e7eb', r: 9, ghiChu }, (i / PHONG.length) * 6.283 + 0.3, 250); for (const p of phong) canh.push([p, id, 4]); };
    sl('sl:sp', `Mặt hàng (${s.sp.length})`, ['ban'], 'sp');
    sl('sl:kh', `Khách hàng (${s.kh.toLocaleString('vi-VN')})`, ['khach', 'ban'], 'kh');
    sl('sl:don', `Đơn hàng (${s.don.toLocaleString('vi-VN')})`, ['ban', 'tien'], 'don');
    s.topSp.slice(0, 6).forEach((x, i) => { them({ id: 'sp:' + i, ten: x.ten, loai: 'sl', mau: '#9ca3af', r: 4, ghiChu: `${x.ten}: ${vnd(x.dt)} · bán ${x.sl}` }, 1, 330); canh.push(['sl:sp', 'sp:' + i, 0]); });
    s.topKh.slice(0, 6).forEach((x, i) => { them({ id: 'kh:' + i, ten: x.ten, loai: 'sl', mau: '#9ca3af', r: 4, ghiChu: `${x.ten}: ${vnd(x.dt)} · ${x.don} đơn` }, 2, 330); canh.push(['sl:kh', 'kh:' + i, 0]); });
  }
  return { nut, canh };
}

/** Một bước mô phỏng lực: đẩy nhau, kéo theo cạnh, hút nhẹ về tâm. */
function buoc(nut: Nut[], canh: [Nut, Nut, number][], giu: Nut | null) {
  for (let i = 0; i < nut.length; i++) for (let j = i + 1; j < nut.length; j++) {
    const a = nut[i], b = nut[j]; let dx = b.x - a.x, dy = b.y - a.y; const d2 = dx * dx + dy * dy + 0.01;
    if (d2 > 90000) continue;
    const f = 600 / d2; dx *= f; dy *= f; a.vx -= dx; a.vy -= dy; b.vx += dx; b.vy += dy;
  }
  for (const [a, b, k] of canh) {
    const dai = k === 1 ? 150 : k === 2 ? 190 : k === 3 ? 60 : k === 4 ? 110 : 70, luc = k === 3 ? 0.004 : 0.02;
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy) || 1, f = (d - dai) * luc / d;
    a.vx += dx * f; a.vy += dy * f; b.vx -= dx * f; b.vy -= dy * f;
  }
  let dong = 0;
  for (const n of nut) {
    if (n === giu || n.id === 'goc') { n.vx = n.vy = 0; if (n.id === 'goc' && n !== giu) { n.x *= 0.9; n.y *= 0.9; } continue; }
    n.vx = (n.vx - n.x * 0.0008) * 0.82; n.vy = (n.vy - n.y * 0.0008) * 0.82; n.x += n.vx; n.y += n.vy; dong += Math.abs(n.vx) + Math.abs(n.vy);
  }
  return dong / nut.length;
}


const HE_THONG = 'Bạn là "Bộ não" của cửa hàng. CHỈ được trả lời bằng thông tin trong các đoạn tài liệu và SỐ LIỆU BÁN HÀNG được cung cấp. ' +
  'Sau mỗi ý ghi nguồn dạng [Tên tài liệu] hoặc [Số liệu bán hàng]. Nếu không có thông tin để trả lời, nói rõ "Tài liệu đã nạp chưa có thông tin này" và gợi ý nên nạp loại tài liệu nào — tuyệt đối không bịa hay dùng kiến thức ngoài.';
const MOT_TL = 'Bạn đọc DUY NHẤT tài liệu được cung cấp. Chỉ trả lời từ nội dung đó; không có thì nói "Tài liệu này không nhắc tới". Không dùng kiến thức ngoài.';

export default function BoNao() {
  const [ds, setDs] = useState<TaiLieu[]>([]);
  const [sl, setSl] = useState<SoLieu | null>(null);
  const [chon, setChon] = useState<Nut | null>(null);
  const [cau, setCau] = useState('');
  const [nhac, setNhac] = useState('');
  const [ls, setLs] = useState<{ hoi: string; dap: string; nguon: string[] }[]>([]);
  const [cauTl, setCauTl] = useState('');
  const [dapTl, setDapTl] = useState<{ id: string; hoi: string; dap: string }[]>([]);
  const ai = useAI();
  const khungChon = useRef<HTMLDivElement>(null);
  // Bảng chi tiết nằm dưới sơ đồ: bấm chấm thì cuộn tới để thấy ngay.
  useEffect(() => { if (chon) khungChon.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, [chon?.id]);
  useEffect(() => { const d = () => void docHet<TaiLieu>('taiLieu').then((x) => setDs([...x].sort((a, b) => (b.sua || 0) - (a.sua || 0)))); d(); const t = setInterval(d, 5000); return () => clearInterval(t); }, []);
  // Đơn có thể tới vài nghìn: đọc thưa hơn tài liệu.
  useEffect(() => { const d = () => void Promise.all([docErp<SanPham>('sanPham'), docCrm<LienHe>('lienHe'), docErp<DonHang>('donHang')]).then(([a, b, c]) => setSl(tinhSoLieu(a, b, c)), () => {}); d(); const t = setInterval(d, 30000); return () => clearInterval(t); }, []);

  const khoa = ds.map((t) => t.id + (t.sua || 0)).join() + '|' + (sl ? `${sl.sp.length}.${sl.kh}.${sl.don}` : '');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const dt = useMemo(() => dungNut(ds, sl), [khoa]);

  // Sơ đồ động: vị trí nằm trong ref, chỉ đếm khung hình vào state để vẽ lại.
  const [, setKhung] = useState(0);
  const [nhin, setNhin] = useState({ x: 0, y: 0, z: 1, xoay: 0 });
  const [tuXoay, setTuXoay] = useState(false);
  const giu = useRef<Nut | null>(null);
  const daKeo = useRef(0);
  const keo = useRef<{ x: number; y: number; ox: number; oy: number; xoay: boolean; o: number } | null>(null);
  const nhom = useRef<SVGGElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const nutRef = useRef(dt.nut), canhRef = useRef<[Nut, Nut, number][]>([]);
  useEffect(() => {
    // Giữ vị trí cũ của nút còn tồn tại khi dữ liệu đổi, để sơ đồ không nhảy lại từ đầu.
    const cu = new Map(nutRef.current.map((n) => [n.id, n]));
    for (const n of dt.nut) { const c = cu.get(n.id); if (c) { n.x = c.x; n.y = c.y; } }
    nutRef.current = dt.nut;
    const m = new Map(dt.nut.map((n) => [n.id, n]));
    canhRef.current = dt.canh.map(([a, b, k]) => [m.get(a)!, m.get(b)!, k] as [Nut, Nut, number]).filter((c) => c[0] && c[1]);
  }, [dt]);
  useEffect(() => {
    let id = 0, nghi = 0;
    const lap = () => {
      const dong = buoc(nutRef.current, canhRef.current, giu.current);
      nghi = dong < 0.02 && !giu.current ? nghi + 1 : 0;
      if (nghi < 30) setKhung((k) => k + 1);
      id = requestAnimationFrame(lap);
    };
    id = requestAnimationFrame(lap);
    return () => cancelAnimationFrame(id);
  }, []);
  useEffect(() => {
    if (!tuXoay || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => setNhin((v) => ({ ...v, xoay: (v.xoay + 0.4) % 360 })), 40);
    return () => clearInterval(t);
  }, [tuXoay]);
  useEffect(() => {
    const el = svg.current; if (!el) return;
    const lan = (e: WheelEvent) => { e.preventDefault(); setNhin((v) => ({ ...v, z: Math.min(4, Math.max(0.25, v.z * (e.deltaY < 0 ? 1.12 : 0.89))) })); };
    el.addEventListener('wheel', lan, { passive: false });
    return () => el.removeEventListener('wheel', lan);
  }, [ds.length]);

  const diem = (e: React.PointerEvent) => { const m = nhom.current!.getScreenCTM()!.inverse(); const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m); return p; };
  const xuong = (e: React.PointerEvent, n?: Nut) => {
    (e.target as Element).setPointerCapture(e.pointerId);
    if (n) { giu.current = n; daKeo.current = 0; return; }
    keo.current = { x: e.clientX, y: e.clientY, ox: nhin.x, oy: nhin.y, xoay: e.shiftKey || e.button === 2, o: nhin.xoay };
  };
  const di = (e: React.PointerEvent) => {
    if (giu.current) { daKeo.current++; const p = diem(e); giu.current.x = p.x; giu.current.y = p.y; setKhung((k) => k + 1); return; }
    const k = keo.current; if (!k) return;
    if (k.xoay) setNhin((v) => ({ ...v, xoay: k.o + (e.clientX - k.x) * 0.5 }));
    else setNhin((v) => ({ ...v, x: k.ox + e.clientX - k.x, y: k.oy + e.clientY - k.y }));
  };
  const len = () => { const n = giu.current; if (n && daKeo.current < 4 && n.loai !== 'goc') setChon(n); giu.current = null; keo.current = null; };

  async function hoi() {
    const c = cau.trim(); if (!c) return;
    if (ai.dang) { setNhac('AI đang trả lời câu trước — chờ xong rồi bấm Hỏi.'); return; }
    setNhac('');
    const doan = timDoan(ds, c);
    const coSo = sl && (HOI_SO_LIEU.test(bo(c)) || !doan.length);
    const nguon = [...new Set(doan.map((d) => d.tl.ten)), ...(coSo ? ['Số liệu bán hàng'] : [])];
    if (!nguon.length) { setLs((l) => [...l, { hoi: c, dap: 'Tài liệu đã nạp chưa có đoạn nào nhắc tới câu này. Hãy nạp thêm tài liệu liên quan ở **Nạp dữ liệu** rồi hỏi lại.', nguon: [] }]); setCau(''); return; }
    setCau('');
    const ngCanh = doan.map((d, i) => `--- Đoạn ${i + 1} · [${d.tl.ten}] (${d.tl.thuMuc})\n${d.chu}`).join('\n\n') + (coSo ? `\n\n--- [Số liệu bán hàng]\n${chuSoLieu(sl!)}` : '');
    const dap = await ai.hoi(HE_THONG, `TÀI LIỆU:\n${ngCanh}\n\nCÂU HỎI: ${c}`);
    setLs((l) => [...l, { hoi: c, dap: dap || ai.loi || 'Không nhận được trả lời.', nguon }]);
  }

  /** AI đọc riêng một tài liệu: dài thì chỉ gửi các đoạn liên quan của chính tài liệu đó. */
  async function hoiTl(t: TaiLieu, c: string) {
    if (ai.dang || !c.trim()) return;
    const chu = t.noiDung.length <= 14000 ? t.noiDung : (timDoan([t], c, 10).map((d) => d.chu).join('\n\n') || t.noiDung.slice(0, 14000));
    const dap = await ai.hoi(MOT_TL, `TÀI LIỆU [${t.ten}]:\n${chu}\n\nYÊU CẦU: ${c}`);
    setDapTl((l) => [...l, { id: t.id, hoi: c, dap: dap || ai.loi || 'Không nhận được trả lời.' }]);
    setCauTl('');
  }

  const dem = useMemo(() => { const m = new Map<string, number>(); for (const t of ds.slice(0, 160)) { const p = phongCua(t); m.set(p, (m.get(p) || 0) + 1); } return m; }, [ds]);
  const tl = chon?.tl;
  const W = 900, H = 560;
  return (
    <div className="p-4 sm:p-6 space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Bộ não</h1>
        <p className="text-sm text-gray-500">{ds.length} tài liệu{sl ? ` · ${sl.sp.length} mặt hàng · ${sl.kh.toLocaleString('vi-VN')} khách · ${sl.don.toLocaleString('vi-VN')} đơn` : ''} · chia theo phòng ban. Kéo chấm để di chuyển, kéo nền để dời, lăn chuột để phóng to, Shift+kéo (hoặc chuột phải) để xoay.</p>
      </div>
      <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
        <div className="min-w-0 rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-950 relative overflow-hidden">
          <div className="absolute top-2 left-2 z-10 flex flex-wrap gap-1 text-xs">
            {[['−', () => setNhin((v) => ({ ...v, z: Math.max(0.25, v.z / 1.2) }))], ['+', () => setNhin((v) => ({ ...v, z: Math.min(4, v.z * 1.2) }))], ['⟲', () => setNhin((v) => ({ ...v, xoay: v.xoay - 15 }))], ['⟳', () => setNhin((v) => ({ ...v, xoay: v.xoay + 15 }))]].map(([t, f]) =>
              <button key={t as string} onClick={f as () => void} className="w-7 h-7 rounded bg-gray-800 text-gray-100 hover:bg-gray-700" aria-label={t as string}>{t as string}</button>)}
            <button onClick={() => setTuXoay((x) => !x)} className={'px-2 h-7 rounded ' + (tuXoay ? 'bg-amber-500 text-gray-950' : 'bg-gray-800 text-gray-100')}>Tự xoay</button>
            <button onClick={() => setNhin({ x: 0, y: 0, z: 1, xoay: 0 })} className="px-2 h-7 rounded bg-gray-800 text-gray-100">Đặt lại</button>
          </div>
          <div className="absolute bottom-2 left-2 z-10 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-gray-300">
            {PHONG.map((p) => <span key={p.id}><span className="inline-block w-2 h-2 rounded-full mr-1" style={{ background: p.mau }} />{p.ten} {dem.get(p.id) || 0}</span>)}
          </div>
          <svg ref={svg} viewBox={`${-W / 2} ${-H / 2} ${W} ${H}`} className="w-full touch-none select-none cursor-grab" role="img" aria-label="Sơ đồ bộ não"
            onPointerDown={(e) => xuong(e)} onPointerMove={di} onPointerUp={len} onPointerLeave={len} onContextMenu={(e) => e.preventDefault()}>
            <g ref={nhom} transform={`translate(${nhin.x} ${nhin.y}) scale(${nhin.z}) rotate(${nhin.xoay})`}>
              {canhRef.current.map(([a, b, k], i) => <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                stroke={k === 2 ? '#fbbf24' : k === 3 ? '#f59e0b' : k === 4 ? '#9ca3af' : '#374151'} strokeOpacity={k === 3 ? 0.35 : 0.8} strokeWidth={k === 2 ? 2 : k === 4 ? 1.2 : 0.8} strokeDasharray={k === 4 ? '4 3' : undefined} />)}
              {nutRef.current.map((n) => (
                <g key={n.id} className="cursor-pointer" onPointerDown={(e) => { e.stopPropagation(); xuong(e, n); }}>
                  <circle cx={n.x} cy={n.y} r={chon?.id === n.id ? n.r + 3 : n.r} fill={n.mau} stroke={chon?.id === n.id ? '#fff' : 'none'} strokeWidth={2}><title>{n.ghiChu && n.ghiChu.length > 3 ? n.ghiChu : n.ten}</title></circle>
                  {(n.loai !== 'tl' || chon?.id === n.id) && <text x={n.x} y={n.loai === 'goc' ? n.y + 4 : n.y - n.r - 4} textAnchor="middle" fontSize={n.loai === 'goc' ? 9 : n.loai === 'pb' ? 12 : 9}
                    fontWeight={n.loai === 'pb' || n.loai === 'goc' ? 700 : 400} fill={n.loai === 'goc' ? '#111827' : '#e5e7eb'} transform={`rotate(${-nhin.xoay} ${n.x} ${n.y})`} pointerEvents="none">{n.ten.length > 26 ? n.ten.slice(0, 25) + '…' : n.ten}</text>}
                </g>
              ))}
            </g>
          </svg>
          {ds.length === 0 && !sl?.don && <p className="absolute inset-x-0 top-1/2 text-center text-gray-400 text-sm">Chưa có tài liệu. Vào <a className="underline" href="#/nap-du-lieu">Nạp dữ liệu</a> để thả tệp/thư mục.</p>}
        </div>
        <div className="min-w-0 rounded-xl border border-gray-200 dark:border-gray-800 p-3 flex flex-col gap-3 min-h-[420px]">
          <div className="font-medium">Hỏi bộ não</div>
          <ChonModelAI ai={ai} />
          <div className="flex-1 space-y-3 overflow-y-auto max-h-[460px] text-sm">
            {ls.length === 0 && !ai.dang && <p className="text-gray-500">Ví dụ: "Chính sách đổi trả thế nào?", "Mặt hàng nào bán chạy nhất?", "Khách nào mua nhiều nhất?"</p>}
            {ls.map((m, i) => (
              <div key={i} className="space-y-1">
                <div className="font-medium">❯ {m.hoi}</div>
                <ChuMarkdown chu={m.dap} />
                {m.nguon.length > 0 && <div className="text-xs text-gray-500">Nguồn đã đọc: {m.nguon.join(' · ')}</div>}
              </div>
            ))}
            {ai.dang && !tl && <ChuMarkdown chu={ai.ra || 'Đang đọc tài liệu…'} />}
          </div>
          {nhac && <p className="text-xs text-amber-600">{nhac}</p>}
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void hoi(); }}>
            <input className="flex-1 min-w-0 rounded-lg border border-gray-300 dark:border-gray-700 bg-transparent px-3 py-2 text-sm" value={cau} onChange={(e) => setCau(e.target.value)} placeholder="Hỏi về tài liệu, mặt hàng, khách…" aria-label="Câu hỏi" />
            <button className="rounded-lg bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 px-3 text-sm disabled:opacity-50" disabled={!cau.trim()}>{ai.dang ? 'Đang trả lời…' : 'Hỏi'}</button>
          </form>
        </div>
      </div>
      {chon && (
        <div ref={khungChon} className="rounded-xl border border-gray-200 dark:border-gray-800 p-4 space-y-3 scroll-mt-4">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0"><div className="font-medium truncate">{chon.ten}</div>
              <div className="text-xs text-gray-500">{tl ? `${tl.thuMuc} · ${tl.noiDung.length.toLocaleString('vi')} ký tự · phòng ${PHONG.find((p) => p.id === phongCua(tl))!.ten}` : chon.loai === 'pb' ? `${dem.get(chon.id) || 0} tài liệu` : 'Số liệu bán hàng'}</div></div>
            <button className="text-sm text-gray-500" onClick={() => setChon(null)}>Đóng</button>
          </div>
          {tl && (<>
            <div className="flex flex-wrap gap-2 text-sm">
              {['Tóm tắt tài liệu này trong 5 ý chính', 'Liệt kê các quy định, con số, hạn mức có trong tài liệu', 'Nhân viên mới cần nhớ gì từ tài liệu này?'].map((y) =>
                <button key={y} disabled={ai.dang} onClick={() => void hoiTl(tl, y)} className="rounded-lg border border-gray-300 dark:border-gray-700 px-2 py-1 disabled:opacity-50">{y.split(' ').slice(0, 4).join(' ')}…</button>)}
            </div>
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void hoiTl(tl, cauTl); }}>
              <input className="flex-1 min-w-0 rounded-lg border border-gray-300 dark:border-gray-700 bg-transparent px-3 py-2 text-sm" value={cauTl} onChange={(e) => setCauTl(e.target.value)} placeholder="Hỏi riêng tài liệu này…" aria-label="Hỏi riêng tài liệu" />
              <button className="rounded-lg bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 px-3 text-sm disabled:opacity-50" disabled={ai.dang || !cauTl.trim()}>AI đọc</button>
            </form>
            <div className="space-y-3 text-sm">
              {dapTl.filter((x) => x.id === tl.id).map((x, i) => <div key={i}><div className="font-medium">❯ {x.hoi}</div><ChuMarkdown chu={x.dap} /></div>)}
              {ai.dang && <ChuMarkdown chu={ai.ra || 'AI đang đọc tài liệu…'} />}
            </div>
            <details><summary className="text-sm cursor-pointer text-gray-500">Xem nội dung gốc</summary>
              <pre className="mt-2 whitespace-pre-wrap text-sm max-h-80 overflow-y-auto">{tl.noiDung.slice(0, 8000)}</pre></details>
          </>)}
          {chon.loai === 'pb' && <ul className="text-sm list-disc pl-5 max-h-64 overflow-y-auto">{ds.filter((t) => phongCua(t) === chon.id).map((t) => <li key={t.id}><button className="underline" onClick={() => setChon(nutRef.current.find((n) => n.id === 'tl:' + t.id) || null)}>{t.ten}</button></li>)}</ul>}
          {chon.loai === 'sl' && sl && (chon.ghiChu === 'sp' ? <ul className="text-sm list-disc pl-5">{sl.topSp.map((x) => <li key={x.ten}>{x.ten}: {vnd(x.dt)} · bán {x.sl}</li>)}</ul>
            : chon.ghiChu === 'kh' ? <ul className="text-sm list-disc pl-5">{sl.topKh.map((x) => <li key={x.ten}>{x.ten}: {vnd(x.dt)} · {x.don} đơn</li>)}</ul>
            : chon.ghiChu === 'don' ? <p className="text-sm">{sl.don.toLocaleString('vi-VN')} đơn · doanh thu {vnd(sl.dt)}. Liên quan phòng Kinh doanh, Kho, Kế toán.</p>
            : <p className="text-sm">{chon.ghiChu}</p>)}
        </div>
      )}
    </div>
  );
}
