import { useEffect, useMemo, useState } from 'react';
import KhungUngDung from './KhungUngDung';
import { homNay } from '../../../lib/erp-db';
import { docHet as docNs, type NhanVien } from '../../../lib/nhan-su-db';
import { docHet, cacNgay, TEN_DON, type CongViec, type LichHop, type DonDuyet } from '../../../lib/van-hanh-db';
import { the, nutVien, nutNho, ngayVN } from './erp-ui';

/** Lịch chung: hạn việc, cuộc họp, nghỉ phép / tăng ca trên một lưới tháng, lọc theo phòng ban. */
type Muc = { ngay: string; loai: 'viec' | 'hop' | 'don'; chu: string; nguoi: string[] };
const MAU_MUC = { viec: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200', hop: 'bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-200', don: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200' };
const THU = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const iso = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

export default function Lich() {
  const [cv, setCv] = useState<CongViec[]>([]);
  const [hop, setHop] = useState<LichHop[]>([]);
  const [don, setDon] = useState<DonDuyet[]>([]);
  const [nv, setNv] = useState<NhanVien[]>([]);
  const [pb, setPb] = useState('');
  const [thang, setThang] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [chieu, setChieu] = useState(0);
  useEffect(() => {
    void Promise.all([docHet<CongViec>('congViec'), docHet<LichHop>('lichHop'), docHet<DonDuyet>('donDuyet'), docNs<NhanVien>('nhanVien')])
      .then(([a, b, c, d]) => { setCv(a); setHop(b); setDon(c); setNv(d); });
  }, []);
  const phongBan = useMemo(() => [...new Set(nv.map((n) => n.phongBan).filter(Boolean))], [nv]);
  const tenNv = (id: string) => nv.find((n) => n.id === id)?.ten || '';
  const hop_pb = (ids: string[]) => !pb || ids.some((id) => nv.find((n) => n.id === id)?.phongBan === pb);
  const muc = useMemo(() => {
    const ds: Muc[] = [];
    cv.filter((v) => v.han && v.tt !== 'xong').forEach((v) => ds.push({ ngay: v.han, loai: 'viec', chu: v.ten, nguoi: [v.nguoiId] }));
    hop.forEach((h) => ds.push({ ngay: h.ngay, loai: 'hop', chu: `${h.gio} ${h.ten}`, nguoi: h.nguoiIds || [] }));
    don.filter((d) => (d.loai === 'nghi-phep' || d.loai === 'tang-ca') && d.tt !== 'tu-choi' && d.tu)
      .forEach((d) => cacNgay(d.tu, d.den || d.tu).forEach((n) => ds.push({ ngay: n, loai: 'don', chu: `${TEN_DON[d.loai].ten}: ${tenNv(d.nguoiId)}`, nguoi: [d.nguoiId] })));
    return ds.filter((m) => hop_pb(m.nguoi));
  }, [cv, hop, don, nv, pb]);
  const theoNgay = useMemo(() => { const m = new Map<string, Muc[]>(); muc.forEach((x) => m.set(x.ngay, [...(m.get(x.ngay) || []), x])); return m; }, [muc]);
  const o = useMemo(() => {
    const dau = new Date(thang); dau.setDate(1 - ((thang.getDay() + 6) % 7));
    return Array.from({ length: 42 }, (_, i) => { const d = new Date(dau); d.setDate(dau.getDate() + i); return d; });
  }, [thang]);
  const hn = homNay();
  const bayNgay = cacNgay(hn, iso(new Date(Date.now() + 6 * 864e5)));
  const doi = (n: number) => { setChieu(n); setThang(new Date(thang.getFullYear(), thang.getMonth() + n, 1)); };

  return (
    <KhungUngDung duong="/dashboard/ung-dung/lich" tieuDe="Lịch công ty" icon="ri-calendar-2-line"
      mo="Hạn việc, cuộc họp, nghỉ phép và tăng ca trên một lịch, lọc theo phòng ban.">
      <style>{`@keyframes truotP{from{opacity:0;transform:translateX(16px)}to{opacity:1;transform:none}}@keyframes truotT{from{opacity:0;transform:translateX(-16px)}to{opacity:1;transform:none}}
        .truot1{animation:truotP .3s ease both}.truot-1{animation:truotT .3s ease both}@media (prefers-reduced-motion:reduce){.truot1,.truot-1{animation:none}}`}</style>
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <button type="button" className={nutNho} onClick={() => doi(-1)} aria-label="Tháng trước"><i className="ri-arrow-left-s-line" /></button>
        <div className="font-semibold min-w-[8rem] text-center">Tháng {thang.getMonth() + 1}/{thang.getFullYear()}</div>
        <button type="button" className={nutNho} onClick={() => doi(1)} aria-label="Tháng sau"><i className="ri-arrow-right-s-line" /></button>
        <button type="button" className={nutVien} onClick={() => { setChieu(0); const d = new Date(); setThang(new Date(d.getFullYear(), d.getMonth(), 1)); }}>Hôm nay</button>
        <select value={pb} onChange={(e) => setPb(e.target.value)} className="ml-auto rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-3 py-1.5 text-sm">
          <option value="">Mọi phòng ban</option>{phongBan.map((p) => <option key={p}>{p}</option>)}
        </select>
      </div>
      <div className="grid lg:grid-cols-[1fr_18rem] gap-4">
        <div className={`${the} p-2 overflow-x-auto`}>
          <div key={thang.toISOString()} className={`grid grid-cols-7 gap-1 min-w-[560px] ${chieu ? 'truot' + chieu : ''}`}>
            {THU.map((t) => <div key={t} className="text-xs text-center text-gray-500 py-1">{t}</div>)}
            {o.map((d) => {
              const k = iso(d), ds = theoNgay.get(k) || [], ngoai = d.getMonth() !== thang.getMonth();
              return (
                <div key={k} className={`min-h-[88px] rounded-lg p-1 border transition-colors ${k === hn ? 'border-emerald-500 bg-emerald-50/40 dark:bg-emerald-900/10' : 'border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/50'} ${ngoai ? 'opacity-40' : ''}`}>
                  <div className={`text-xs tabular-nums ${k === hn ? 'font-bold text-emerald-700' : 'text-gray-500'}`}>{d.getDate()}</div>
                  <div className="grid gap-0.5 mt-0.5">
                    {ds.slice(0, 3).map((m, i) => <div key={i} title={m.chu} className={`text-[10.5px] leading-tight truncate rounded px-1 py-0.5 ${MAU_MUC[m.loai]}`}>{m.chu}</div>)}
                    {ds.length > 3 && <div className="text-[10.5px] text-gray-500 px-1">+{ds.length - 3} nữa</div>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        <section className={`${the} p-4`}>
          <div className="font-semibold mb-3">7 ngày tới</div>
          <div className="grid gap-3">
            {bayNgay.map((n) => { const ds = theoNgay.get(n) || []; return ds.length ? (
              <div key={n}>
                <div className="text-xs text-gray-500 mb-1">{n === hn ? 'Hôm nay' : ngayVN(n)}</div>
                <div className="grid gap-1">{ds.map((m, i) => <div key={i} className={`text-xs rounded-md px-2 py-1 ${MAU_MUC[m.loai]}`}>{m.chu}</div>)}</div>
              </div>) : null; })}
            {!bayNgay.some((n) => theoNgay.get(n)?.length) && <div className="text-sm text-gray-500">Không có gì trong 7 ngày tới.</div>}
          </div>
          <div className="mt-4 flex flex-wrap gap-2 text-[11px]">
            <span className={`px-1.5 rounded ${MAU_MUC.viec}`}>Hạn việc</span><span className={`px-1.5 rounded ${MAU_MUC.hop}`}>Họp</span><span className={`px-1.5 rounded ${MAU_MUC.don}`}>Nghỉ / tăng ca</span>
          </div>
        </section>
      </div>
    </KhungUngDung>
  );
}
