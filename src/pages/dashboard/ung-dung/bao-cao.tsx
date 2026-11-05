import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { docHet as docVh, type CongViec, type DonDuyet } from '../../../lib/van-hanh-db';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import KhungUngDung from './KhungUngDung';
import { tongQuan, vnd, type TongQuan } from '../../../lib/erp-db';
import { the, ChiSo } from './erp-ui';

/**
 * Báo cáo tổng quan — gom báo cáo cuối ngày (KiotViet/Sapo: đơn, doanh thu, thu chi trong ngày)
 * với số tháng, tồn kho, công nợ, CRM. Dùng lại ở trang chủ bản chạy trên máy.
 */
const gon = (n: number) => Math.abs(n) >= 1e9 ? (n / 1e9).toFixed(1).replace('.0', '') + ' tỷ' : Math.abs(n) >= 1e6 ? (n / 1e6).toFixed(1).replace('.0', '') + ' tr' : Math.abs(n) >= 1e3 ? Math.round(n / 1e3) + 'k' : String(n);

function CanXuLy({ duong }: { duong: (id: string) => string }) {
  const [d, setD] = useState<{ qua: number; cho: number; ai: number; don: number } | null>(null);
  useEffect(() => {
    void Promise.all([docVh<CongViec>('congViec'), docVh<DonDuyet>('donDuyet')]).then(([cv, dd]) => {
      const d0 = new Date(), hn = new Date(d0.getTime() - d0.getTimezoneOffset() * 60000).toISOString().slice(0, 10), mo = cv.filter((v) => v.tt !== 'xong');
      setD({ qua: mo.filter((v) => v.han && v.han < hn).length, cho: cv.filter((v) => v.tt === 'cho-duyet').length,
        ai: mo.filter((v) => !v.nguoiId && (v as { tuViec?: string }).tuViec).length, don: dd.filter((x) => x.tt === 'cho').length });
    }).catch(() => setD(null));
  }, []);
  if (!d || !(d.qua + d.cho + d.ai + d.don)) return null;
  const muc = [
    { n: d.qua, t: 'việc quá hạn', i: 'ri-alarm-warning-line', m: 'text-red-600 bg-red-50 dark:bg-red-900/20', den: 'cong-viec' },
    { n: d.cho, t: 'việc chờ duyệt', i: 'ri-checkbox-circle-line', m: 'text-violet-600 bg-violet-50 dark:bg-violet-900/20', den: 'cong-viec' },
    { n: d.ai, t: 'đề xuất AI chưa giao', i: 'ri-robot-2-line', m: 'text-sky-600 bg-sky-50 dark:bg-sky-900/20', den: 'luong-viec' },
    { n: d.don, t: 'đơn chờ duyệt', i: 'ri-file-list-3-line', m: 'text-amber-600 bg-amber-50 dark:bg-amber-900/20', den: 'duyet-don' },
  ].filter((x) => x.n);
  return (
    <div className={`${the} p-3 flex flex-wrap items-center gap-2`}>
      <span className="text-sm font-medium mr-1">Cần xử lý</span>
      {muc.map((x) => (
        <Link key={x.t} to={duong(x.den)} className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm transition-transform hover:-translate-y-0.5 ${x.m}`}>
          <i className={x.i} /><b className="tabular-nums">{x.n}</b> {x.t}
        </Link>
      ))}
    </div>
  );
}

export function TongQuanERP({ duong = (id: string) => '/dashboard/ung-dung/' + id }: { duong?: (id: string) => string }) {
  const [t, setT] = useState<TongQuan | null>(null);
  useEffect(() => {
    const nap = () => void tongQuan().then(setT).catch(() => setT(null));
    nap();
    // Quay lại tab sau khi bán ở trang khác: số cập nhật luôn.
    window.addEventListener('focus', nap);
    return () => window.removeEventListener('focus', nap);
  }, []);
  if (!t) return <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <div key={i} className={`${the} h-[76px] animate-pulse`} />)}</div>;
  const coDuLieu = t.soSp || t.donThang || t.soKhach;
  return (
    <div className="grid gap-4">
      <CanXuLy duong={duong} />
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <ChiSo icon="ri-money-dollar-circle-line" mau="xanh" nhan="Doanh thu hôm nay" so={vnd(t.dtHomNay)} phu={`${t.slHomNay} món đã bán`} />
        <ChiSo icon="ri-funds-line" mau="lam" nhan="Lợi nhuận gộp hôm nay" so={vnd(t.laiHomNay)} phu={t.dtHomNay ? `biên ${Math.round((t.laiHomNay / t.dtHomNay) * 100)}%` : '—'} />
        <ChiSo icon="ri-shopping-bag-3-line" mau="tim" nhan="Đơn bán hôm nay" so={t.donHomNay} phu={`Thu ${gon(t.thuHomNay)} · Chi ${gon(t.chiHomNay)}`} />
        <ChiSo icon="ri-close-circle-line" mau="do" nhan="Đơn huỷ hôm nay" so={t.huyHomNay} phu={`${t.huyThang} đơn trong tháng`} />
        <ChiSo icon="ri-calendar-check-line" mau="cam" nhan="Doanh thu tháng này" so={vnd(t.dtThang)} phu={`${t.donThang} đơn · lãi ${gon(t.laiThang)}`} />
        <ChiSo icon="ri-archive-line" mau="lam" nhan="Giá trị tồn kho" so={vnd(t.giaTriTon)} phu={`${t.soSp} mã · ${t.sapHet} sắp hết`} />
        <ChiSo icon="ri-hand-coin-line" mau="vang" nhan="Khách còn nợ" so={vnd(t.congNo)} />
        <ChiSo icon="ri-contacts-book-2-line" mau="xanh" nhan="Khách hàng (CRM)" so={t.soKhach} phu={`${t.soCoHoi} cơ hội · ${t.viecMo} việc mở`} />
      </div>

      {coDuLieu ? (
        <div className="grid lg:grid-cols-[1fr_20rem] gap-4">
          <section className={`${the} p-4`}>
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
              <h2 className="font-semibold text-gray-900 dark:text-gray-100">Doanh thu 14 ngày</h2>
              <div className="flex gap-3 text-xs text-gray-500">
                <span className="inline-flex items-center gap-1"><i className="w-2.5 h-2.5 rounded-sm bg-[#2f9e44]" />Doanh thu</span>
                <span className="inline-flex items-center gap-1"><i className="w-2.5 h-2.5 rounded-sm bg-sky-500" />Lãi gộp</span>
              </div>
            </div>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={t.theoNgay} margin={{ left: -8, right: 8, top: 4 }}>
                  <defs>
                    <linearGradient id="gDt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2f9e44" stopOpacity={0.28} /><stop offset="1" stopColor="#2f9e44" stopOpacity={0} /></linearGradient>
                    <linearGradient id="gLai" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0ea5e9" stopOpacity={0.22} /><stop offset="1" stopColor="#0ea5e9" stopOpacity={0} /></linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-gray-200 dark:text-gray-800" vertical={false} />
                  <XAxis dataKey="ngay" tick={{ fontSize: 11, fill: '#9ca3af' }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
                  <YAxis tickFormatter={gon} tick={{ fontSize: 11, fill: '#9ca3af' }} tickLine={false} axisLine={false} width={44} />
                  <Tooltip formatter={(v) => vnd(Number(v))} contentStyle={{ borderRadius: 10, fontSize: 12 }} />
                  <Area type="monotone" dataKey="dt" name="Doanh thu" stroke="#2f9e44" strokeWidth={2} fill="url(#gDt)" />
                  <Area type="monotone" dataKey="lai" name="Lãi gộp" stroke="#0ea5e9" strokeWidth={2} fill="url(#gLai)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>
          <div className="grid gap-4 content-start">
            <section className={`${the} p-4`}>
              <h2 className="font-semibold text-gray-900 dark:text-gray-100 mb-3 text-sm">Bán chạy tháng này</h2>
              {!t.topSp.length ? <p className="text-sm text-gray-500">Chưa có đơn trong tháng.</p> : t.topSp.map((s, i) => (
                <div key={s.ten} className="flex items-center gap-2 py-1.5 text-sm">
                  <span className={`w-5 h-5 rounded-md grid place-items-center text-[11px] font-semibold ${i === 0 ? 'bg-amber-400 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-500'}`}>{i + 1}</span>
                  <span className="flex-1 truncate">{s.ten}</span><span className="text-xs text-gray-500 tabular-nums">{s.sl} · {gon(s.dt)}</span>
                </div>
              ))}
            </section>
            <section className={`${the} p-4`}>
              <div className="flex items-center justify-between mb-3"><h2 className="font-semibold text-gray-900 dark:text-gray-100 text-sm">Cần nhập thêm</h2>
                <Link to={duong('kho-hang')} className="text-xs text-[#2f9e44]">Kho hàng →</Link></div>
              {!t.sapHetDs.length ? <p className="text-sm text-gray-500">Tồn kho đang ổn.</p> : t.sapHetDs.map((p) => (
                <div key={p.id} className="flex items-center justify-between py-1.5 text-sm">
                  <span className="truncate">{p.ten}</span>
                  <span className={`text-xs px-2 py-0.5 rounded-full tabular-nums ${p.ton <= 0 ? 'bg-rose-500/10 text-rose-600' : 'bg-amber-500/10 text-amber-700'}`}>còn {p.ton}</span>
                </div>
              ))}
            </section>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default function BaoCao() {
  return (
    <KhungUngDung duong="/dashboard/ung-dung/bao-cao" tieuDe="Tổng quan bán hàng" icon="ri-dashboard-3-line"
      mo="Báo cáo cuối ngày và tháng: doanh thu, lãi gộp, đơn huỷ, tồn kho, công nợ — tính từ đơn bán, kho và sổ quỹ trên máy này.">
      <TongQuanERP />
    </KhungUngDung>
  );
}
