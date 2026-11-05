import { useCallback, useEffect, useMemo, useState } from 'react';
import KhungUngDung from './KhungUngDung';
import {
  docHet, taoDon, huyDon, duyetDon, thuNo, soDonTiep, taoId, homNay, vnd, tienHang, tongDon, laiDon, TEN_TT,
  type SanPham, type DonHang, type DongDon, type ThanhToan,
  sapHet as canNhap,
} from '../../../lib/erp-db';
import { docHet as docCrm, ghi as ghiCrm, taoId as taoIdCrm, type LienHe } from '../../../lib/crm-db';
import { docExcel } from '../../../lib/excel';
import { nhapDonExcel } from '../../../lib/nhap-don-excel';
import { o, the, nut, nutVien, nutNho, nhan, ChiSo, Tabs, Trong, Bang, Hop, boDau, so, ngayVN } from './erp-ui';

/**
 * Đơn bán hàng — màn bán kiểu POS (KiotViet/Sapo): tìm hàng → giỏ → chọn khách CRM → thu tiền.
 * Tạo đơn trừ tồn + ghi thu trong một giao dịch; huỷ đơn trả hàng về kho và bỏ khoản thu.
 */
type Tab = 'ban' | 'ds';
type Loc = 'tat-ca' | 'cho' | 'no' | 'huy';

export default function DonHangTrang() {
  const [tab, setTab] = useState<Tab>('ban');
  const [sp, setSp] = useState<SanPham[]>([]);
  const [dh, setDh] = useState<DonHang[]>([]);
  const [kh, setKh] = useState<LienHe[]>([]);
  const [bao, setBao] = useState('');
  const tai = useCallback(async () => {
    const [a, b, c] = await Promise.all([docHet<SanPham>('sanPham'), docHet<DonHang>('donHang'), docCrm<LienHe>('lienHe')]);
    setSp(a.sort((x, y) => x.ten.localeCompare(y.ten))); setDh(b.sort((x, y) => y.ngay.localeCompare(x.ngay) || y.tao - x.tao)); setKh(c.sort((x, y) => x.ten.localeCompare(y.ten)));
  }, []);
  useEffect(() => { void tai(); }, [tai]);

  const hn = homNay();
  const xongHn = dh.filter((d) => d.trangThai === 'xong' && d.ngay === hn);
  const no = dh.filter((d) => d.trangThai === 'xong' && tongDon(d) > d.daThu);

  return (
    <KhungUngDung duong="/dashboard/ung-dung/don-hang" tieuDe="Đơn bán hàng" icon="ri-shopping-cart-2-line"
      mo="Bán tại quầy hoặc chốt đơn online: tạo đơn tự trừ kho, ghi sổ quỹ, theo dõi công nợ. Khách lấy từ CRM.">
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4 mb-5">
        <ChiSo icon="ri-money-dollar-circle-line" mau="xanh" nhan="Doanh thu hôm nay" so={vnd(xongHn.reduce((s, d) => s + tongDon(d), 0))} />
        <ChiSo icon="ri-line-chart-line" mau="lam" nhan="Lãi gộp hôm nay" so={vnd(xongHn.reduce((s, d) => s + laiDon(d), 0))} />
        <ChiSo icon="ri-file-list-3-line" mau="tim" nhan="Đơn hôm nay" so={xongHn.length} phu={`${dh.filter((d) => d.trangThai === 'huy' && d.ngay === hn).length} đơn huỷ`} />
        <ChiSo icon="ri-hand-coin-line" mau={no.length ? 'cam' : 'vang'} nhan="Khách còn nợ" so={vnd(no.reduce((s, d) => s + tongDon(d) - d.daThu, 0))} phu={`${no.length} đơn`} />
      </div>
      <Tabs<Tab> chon={tab} dat={setTab} ds={[
        { id: 'ban', ten: 'Bán hàng', icon: 'ri-shopping-basket-2-line' },
        { id: 'ds', ten: 'Danh sách đơn', icon: 'ri-file-list-3-line', dem: dh.length },
      ]} />
      {bao && <p className="mb-3 text-sm text-emerald-700 dark:text-emerald-400" role="status">{bao}</p>}
      {tab === 'ban'
        ? <Ban sp={sp} kh={kh} xong={(t) => { setBao(t); void tai(); }} />
        : <DanhSach dh={dh} xong={(t) => { setBao(t); void tai(); }} />}
    </KhungUngDung>
  );
}

function Ban({ sp, kh, xong }: { sp: SanPham[]; kh: LienHe[]; xong: (t: string) => void }) {
  const [tim, setTim] = useState('');
  const [gio, setGio] = useState<DongDon[]>([]);
  const [khach, setKhach] = useState<{ id: string; ten: string; sdt: string }>({ id: '', ten: '', sdt: '' });
  const [timKh, setTimKh] = useState('');
  const [giam, setGiam] = useState('');
  const [ship, setShip] = useState('');
  const [tt, setTt] = useState<ThanhToan>('tien-mat');
  const [khachDua, setKhachDua] = useState('');
  const [ghiChu, setGhiChu] = useState('');
  const [ngay, setNgay] = useState(homNay());
  const [loi, setLoi] = useState('');
  const [hoiAm, setHoiAm] = useState(false);
  const [dang, setDang] = useState(false);

  const loc = useMemo(() => { const q = boDau(tim.trim()); return sp.filter((p) => !q || boDau(p.ten + ' ' + p.ma).includes(q)).slice(0, 24); }, [sp, tim]);
  const goiY = useMemo(() => { const q = boDau(timKh.trim()).replace(/\s/g, ''); return q ? kh.filter((k) => boDau(k.ten + k.sdt + k.congTy).replace(/\s/g, '').includes(q)).slice(0, 6) : []; }, [kh, timKh]);
  const them = (p: SanPham) => setGio((g) => { const i = g.findIndex((x) => x.spId === p.id); if (i >= 0) return g.map((x, k) => k === i ? { ...x, sl: x.sl + 1 } : x); return [...g, { spId: p.id, ten: p.ten, sl: 1, gia: p.giaBan, giaVon: p.giaVon }]; });
  const d0 = { dong: gio, giam: so(giam), phiShip: so(ship) };
  const tong = Math.max(0, tienHang(d0) - d0.giam + d0.phiShip);
  const daThu = tt === 'cong-no' ? Math.min(tong, so(khachDua)) : tong;
  const tienThua = tt === 'tien-mat' && so(khachDua) > tong ? so(khachDua) - tong : 0;

  const tao = async (choAm = false) => {
    if (!gio.length) { setLoi('Giỏ hàng trống.'); return; }
    setDang(true); setLoi('');
    try {
      let lienHeId = khach.id;
      // Khách mới gõ tên + SĐT: lưu luôn vào CRM để lần sau chọn lại, khỏi nhập hai nơi.
      if (!lienHeId && khach.ten.trim() && khach.sdt.trim()) {
        lienHeId = taoIdCrm();
        await ghiCrm<LienHe>('lienHe', { id: lienHeId, ten: khach.ten.trim(), sdt: khach.sdt.trim(), email: '', congTy: '', nhan: ['khách mua'], ghiChu: 'Tạo từ đơn bán hàng', tao: Date.now(), sua: Date.now() });
      }
      const d: DonHang = { id: taoId(), so: await soDonTiep(), ngay, lienHeId, tenKhach: khach.ten.trim(), sdt: khach.sdt.trim(), dong: gio, giam: d0.giam, phiShip: d0.phiShip, thanhToan: tt, daThu, trangThai: 'xong', ghiChu: ghiChu.trim(), tao: Date.now() };
      await taoDon(d, choAm);
      setGio([]); setGiam(''); setShip(''); setKhachDua(''); setGhiChu(''); setKhach({ id: '', ten: '', sdt: '' }); setTimKh(''); setHoiAm(false);
      xong(`Đã tạo ${d.so} — ${vnd(tongDon(d))}${tongDon(d) > daThu ? `, khách nợ ${vnd(tongDon(d) - daThu)}` : ''}.`);
    } catch (e) {
      const m = e instanceof Error ? e.message : 'Lỗi';
      setLoi(m); if (/chỉ còn/.test(m)) setHoiAm(true);
    }
    setDang(false);
  };

  if (!sp.length) return <div className={the}><Trong icon="ri-shopping-basket-2-line" tieuDe="Chưa có hàng để bán" mo="Thêm hàng ở trang Kho hàng, hoặc nạp dữ liệu mẫu từ trang chủ." /></div>;
  return (
    <div className="grid lg:grid-cols-[1fr_24rem] gap-4 items-start">
      <div className={the}>
        <div className="p-3 border-b border-gray-100 dark:border-gray-800 relative">
          <i className="ri-search-line absolute left-6 top-1/2 -translate-y-1/2 text-gray-400" />
          <input className={o + ' pl-9'} value={tim} onChange={(e) => setTim(e.target.value)} placeholder="Tìm hàng theo tên hoặc mã — Enter để thêm món đầu tiên"
            onKeyDown={(e) => { if (e.key === 'Enter' && loc[0]) { e.preventDefault(); them(loc[0]); setTim(''); } }} />
        </div>
        <div className="p-3 grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2">
          {loc.map((p) => (
            <button key={p.id} type="button" onClick={() => them(p)} className="text-left rounded-xl border border-gray-200 dark:border-gray-700 p-3 hover:border-[#2f9e44] hover:bg-[#2f9e44]/5 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2f9e44]">
              <div className="text-sm font-medium text-gray-900 dark:text-gray-100 line-clamp-2 min-h-[2.5rem]">{p.ten}</div>
              <div className="mt-1 flex items-center justify-between text-xs">
                <span className="font-semibold text-[#2f9e44] tabular-nums">{vnd(p.giaBan)}</span>
                <span className={p.ton <= 0 ? 'text-rose-600' : canNhap(p) ? 'text-amber-600' : 'text-gray-500'}>còn {p.ton}</span>
              </div>
            </button>
          ))}
        </div>
      </div>

      <form className={`${the} p-4 grid gap-3 lg:sticky lg:top-20`} onSubmit={(e) => { e.preventDefault(); void tao(); }}>
        <div className="relative">
          <span className={nhan}>Khách hàng</span>
          {khach.id ? (
            <div className="flex items-center justify-between rounded-lg border border-[#2f9e44]/40 bg-[#2f9e44]/5 px-3 py-2 text-sm">
              <span><b>{khach.ten}</b> <span className="text-gray-500">{khach.sdt}</span></span>
              <button type="button" className="text-gray-500" aria-label="Bỏ chọn khách" onClick={() => { setKhach({ id: '', ten: '', sdt: '' }); setTimKh(''); }}><i className="ri-close-line" /></button>
            </div>
          ) : (
            <>
              <input className={o} value={timKh} onChange={(e) => { setTimKh(e.target.value); setKhach({ id: '', ten: e.target.value, sdt: khach.sdt }); }} placeholder="Tìm khách trong CRM, hoặc gõ tên khách mới" />
              {goiY.length > 0 && (
                <ul className="absolute z-10 left-0 right-0 mt-1 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 shadow-lg overflow-hidden">
                  {goiY.map((k) => <li key={k.id}><button type="button" className="w-full text-left px-3 py-2 text-sm hover:bg-gray-50 dark:hover:bg-gray-800" onClick={() => { setKhach({ id: k.id, ten: k.ten, sdt: k.sdt }); setTimKh(''); }}>{k.ten} <span className="text-gray-500">{k.sdt}</span></button></li>)}
                </ul>
              )}
              {timKh && !goiY.length && <input className={o + ' mt-2'} value={khach.sdt} onChange={(e) => setKhach({ ...khach, sdt: e.target.value })} placeholder="SĐT khách mới (có SĐT thì tự lưu vào CRM)" />}
            </>
          )}
        </div>

        <div className="rounded-xl border border-gray-100 dark:border-gray-800 divide-y divide-gray-100 dark:divide-gray-800">
          {!gio.length && <p className="p-4 text-center text-sm text-gray-500">Bấm vào hàng bên trái để thêm vào đơn.</p>}
          {gio.map((x, i) => (
            <div key={x.spId} className="p-2.5 grid grid-cols-[1fr_auto] gap-1 text-sm">
              <div className="font-medium text-gray-900 dark:text-gray-100 truncate">{x.ten}</div>
              <button type="button" aria-label={'Bỏ ' + x.ten} className="text-gray-400 hover:text-rose-600" onClick={() => setGio(gio.filter((_, k) => k !== i))}><i className="ri-delete-bin-line" /></button>
              <div className="flex items-center gap-1.5">
                <button type="button" className={nutNho} aria-label="Giảm" onClick={() => setGio(gio.map((y, k) => k === i ? { ...y, sl: Math.max(1, y.sl - 1) } : y))}>−</button>
                <input inputMode="numeric" aria-label="Số lượng" className="w-12 text-center rounded-md border border-gray-200 dark:border-gray-700 bg-transparent py-0.5" value={x.sl} onChange={(e) => setGio(gio.map((y, k) => k === i ? { ...y, sl: Math.max(1, so(e.target.value)) } : y))} />
                <button type="button" className={nutNho} aria-label="Tăng" onClick={() => setGio(gio.map((y, k) => k === i ? { ...y, sl: y.sl + 1 } : y))}>+</button>
                <span className="text-gray-400 mx-1">×</span>
                <input inputMode="numeric" aria-label="Đơn giá" className="w-24 text-right rounded-md border border-gray-200 dark:border-gray-700 bg-transparent py-0.5 px-1 tabular-nums" value={x.gia.toLocaleString('vi-VN')} onChange={(e) => setGio(gio.map((y, k) => k === i ? { ...y, gia: so(e.target.value) } : y))} />
              </div>
              <div className="text-right font-medium tabular-nums">{vnd(x.sl * x.gia)}</div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label><span className={nhan}>Giảm giá</span><input inputMode="numeric" className={o} value={giam} onChange={(e) => setGiam(e.target.value ? so(e.target.value).toLocaleString('vi-VN') : '')} placeholder="0" /></label>
          <label><span className={nhan}>Phí ship thu khách</span><input inputMode="numeric" className={o} value={ship} onChange={(e) => setShip(e.target.value ? so(e.target.value).toLocaleString('vi-VN') : '')} placeholder="0" /></label>
        </div>
        <div className="flex items-baseline justify-between border-t border-dashed border-gray-200 dark:border-gray-700 pt-3">
          <span className="text-sm text-gray-500">Khách cần trả</span>
          <span className="text-2xl font-semibold text-gray-900 dark:text-gray-50 tabular-nums">{vnd(tong)}</span>
        </div>
        <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-gray-100 dark:bg-gray-800" role="radiogroup" aria-label="Thanh toán">
          {(Object.keys(TEN_TT) as ThanhToan[]).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={tt === k} onClick={() => setTt(k)} className={`py-1.5 rounded-md text-xs sm:text-sm ${tt === k ? 'bg-white dark:bg-gray-900 shadow-sm font-medium text-gray-900 dark:text-gray-50' : 'text-gray-600 dark:text-gray-300'}`}>{TEN_TT[k]}</button>
          ))}
        </div>
        {tt !== 'chuyen-khoan' && (
          <label><span className={nhan}>{tt === 'cong-no' ? 'Khách trả trước (phần còn lại ghi nợ)' : 'Khách đưa'}</span>
            <input inputMode="numeric" className={o} value={khachDua} onChange={(e) => setKhachDua(e.target.value ? so(e.target.value).toLocaleString('vi-VN') : '')} placeholder={tt === 'cong-no' ? '0' : vnd(tong)} />
            {tienThua > 0 && <span className="text-sm text-emerald-700 mt-1 block">Trả lại khách: <b className="tabular-nums">{vnd(tienThua)}</b></span>}
            {tt === 'cong-no' && tong > daThu && <span className="text-sm text-orange-600 mt-1 block">Ghi nợ: <b className="tabular-nums">{vnd(tong - daThu)}</b></span>}
          </label>
        )}
        <details className="text-sm"><summary className="cursor-pointer text-gray-500">Ngày bán, ghi chú</summary>
          <div className="grid gap-2 mt-2">
            <input type="date" className={o} value={ngay} max={homNay()} onChange={(e) => setNgay(e.target.value || homNay())} aria-label="Ngày bán" />
            <input className={o} value={ghiChu} onChange={(e) => setGhiChu(e.target.value)} placeholder="Giao trước 5h, gói quà…" aria-label="Ghi chú" />
          </div>
        </details>
        {loi && <div className="text-sm text-rose-600" role="alert">{loi}
          {hoiAm && <button type="button" className="ml-2 underline" onClick={() => void tao(true)}>Vẫn bán (tồn âm)</button>}</div>}
        <button className={nut + ' justify-center py-2.5 text-base'} disabled={!gio.length || dang}><i className="ri-check-line" />Tạo đơn · {vnd(tong)}</button>
      </form>
    </div>
  );
}

function DanhSach({ dh, xong }: { dh: DonHang[]; xong: (t: string) => void }) {
  const soCho = dh.filter((d) => d.trangThai === 'cho').length;
  const [loc, setLoc] = useState<Loc>(soCho ? 'cho' : 'tat-ca');
  const [loiDuyet, setLoiDuyet] = useState('');
  const [tim, setTim] = useState('');
  const [xem, setXem] = useState<DonHang | null>(null);
  const [tra, setTra] = useState('');
  const [xacNhanHuy, setXacNhanHuy] = useState(false);
  const ds = dh.filter((d) => (loc === 'tat-ca' || (loc === 'cho' ? d.trangThai === 'cho' : loc === 'huy' ? d.trangThai === 'huy' : d.trangThai === 'xong' && tongDon(d) > d.daThu))
    && (!tim || boDau(d.so + d.tenKhach + d.sdt).includes(boDau(tim))));
  const dong = () => { setXem(null); setTra(''); setXacNhanHuy(false); setLoiDuyet(''); };
  const duyet = (d: DonHang, choAm = false) => duyetDon(d.id, choAm).then(() => { xong(`Đã duyệt đơn ${d.so}, đã trừ kho.`); dong(); }, (e) => setLoiDuyet(e instanceof Error ? e.message : String(e)));
  if (!dh.length) return <div className={the}><Trong icon="ri-file-list-3-line" tieuDe="Chưa có đơn nào" mo="Đơn tạo ở tab Bán hàng sẽ hiện ở đây. Đơn Shopee, TikTok Shop hay bán ngoài thì nhập từ file Excel." /><div className="p-3 flex justify-center"><NhapExcel xong={xong} /></div></div>;
  return (
    <div className={the}>
      <div className="p-3 flex flex-wrap gap-2 border-b border-gray-100 dark:border-gray-800">
        <input className={o + ' flex-1 min-w-[12rem]'} value={tim} onChange={(e) => setTim(e.target.value)} placeholder="Tìm số đơn, tên, SĐT khách" />
        <select className={o + ' w-auto'} value={loc} onChange={(e) => setLoc(e.target.value as Loc)} aria-label="Lọc đơn">
          <option value="tat-ca">Mọi đơn</option><option value="cho">Chờ duyệt (chat, web, Excel){soCho ? ` · ${soCho}` : ''}</option><option value="no">Còn nợ</option><option value="huy">Đã huỷ</option>
        </select>
        <NhapExcel xong={xong} />
      </div>
      <Bang dau={['Số đơn', 'Ngày', 'Khách', ['Tổng', 'phai'], ['Lãi', 'phai'], 'Thanh toán', '']}>
        {ds.slice(0, 300).map((d) => {
          const con = tongDon(d) - d.daThu;
          return (
            <tr key={d.id} className={d.trangThai === 'huy' ? 'opacity-50' : ''}>
              <td className="font-mono text-xs">{d.so}</td>
              <td className="tabular-nums text-gray-500 whitespace-nowrap">{ngayVN(d.ngay)}</td>
              <td className="min-w-[8rem]">{d.tenKhach || 'Khách lẻ'}</td>
              <td className="text-right tabular-nums font-medium">{vnd(tongDon(d))}</td>
              <td className="text-right tabular-nums text-emerald-600">{d.trangThai === 'xong' ? vnd(laiDon(d)) : '—'}</td>
              <td className="whitespace-nowrap">
                {d.trangThai === 'huy' ? <span className="text-xs px-2 py-0.5 rounded-full bg-gray-500/10 text-gray-500">Đã huỷ</span>
                  : d.trangThai === 'cho' ? <span className="text-xs px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-700 dark:text-sky-300"><i className="ri-chat-3-line" /> Chờ duyệt</span>
                  : con > 0 ? <span className="text-xs px-2 py-0.5 rounded-full bg-orange-500/10 text-orange-600">Nợ {vnd(con)}</span>
                    : <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700">{TEN_TT[d.thanhToan]}</span>}
              </td>
              <td className="text-right"><button type="button" className={nutNho} onClick={() => setXem(d)}>Xem</button></td>
            </tr>
          );
        })}
      </Bang>

      <Hop mo={!!xem} dong={dong} tieuDe={xem ? `Đơn ${xem.so}` : ''}>
        {xem && (
          <div className="grid gap-3 text-sm">
            <div className="flex justify-between text-gray-500"><span>{ngayVN(xem.ngay)} · {TEN_TT[xem.thanhToan]}</span><span>{xem.tenKhach || 'Khách lẻ'} {xem.sdt}</span></div>
            <div className="rounded-lg border border-gray-100 dark:border-gray-800 divide-y divide-gray-100 dark:divide-gray-800">
              {xem.dong.map((x) => <div key={x.spId} className="flex justify-between p-2"><span>{x.ten} × {x.sl}</span><span className="tabular-nums">{vnd(x.sl * x.gia)}</span></div>)}
            </div>
            <dl className="grid grid-cols-[1fr_auto] gap-y-1 tabular-nums">
              {xem.giam > 0 && <><dt className="text-gray-500">Giảm giá</dt><dd>−{vnd(xem.giam)}</dd></>}
              {xem.phiShip > 0 && <><dt className="text-gray-500">Phí ship</dt><dd>{vnd(xem.phiShip)}</dd></>}
              <dt className="font-medium">Tổng</dt><dd className="font-semibold">{vnd(tongDon(xem))}</dd>
              <dt className="text-gray-500">Đã thu</dt><dd>{vnd(xem.daThu)}</dd>
              <dt className="text-gray-500">Lãi gộp</dt><dd className="text-emerald-600">{vnd(laiDon(xem))}</dd>
            </dl>
            {xem.ghiChu && <p className="text-gray-500">Ghi chú: {xem.ghiChu}</p>}
            {xem.trangThai !== 'cho' && loiDuyet && <p className="text-rose-600" role="alert">{loiDuyet}</p>}
            {xem.trangThai === 'cho' && (
              <div className="rounded-lg bg-sky-500/10 p-3 grid gap-2">
                <p>Đơn do chatbot ghi khi khách chốt. Duyệt sẽ cấp số đơn, trừ kho và tính vào doanh thu (ghi công nợ cho tới khi thu tiền).</p>
                {loiDuyet && <p className="text-rose-600">{loiDuyet}</p>}
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={nut} onClick={() => void duyet(xem)}><i className="ri-check-line" /> Duyệt đơn</button>
                  {loiDuyet && <button type="button" className={nutVien} onClick={() => void duyet(xem, true)}>Vẫn duyệt (cho tồn âm)</button>}
                  <button type="button" className={nutVien} onClick={() => void huyDon(xem.id).then(() => { xong(`Đã bỏ đơn chat ${xem.so}.`); dong(); }, (e) => setLoiDuyet(e instanceof Error ? e.message : String(e)))}>Bỏ đơn</button>
                </div>
              </div>
            )}
            {xem.trangThai === 'xong' && tongDon(xem) > xem.daThu && (
              <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void thuNo(xem.id, Math.min(so(tra), tongDon(xem) - xem.daThu)).then(() => { xong(`Đã thu nợ ${xem.so}.`); dong(); }, (e) => setLoiDuyet(e instanceof Error ? e.message : String(e))); }}>
                <input inputMode="numeric" className={o} value={tra} onChange={(e) => setTra(e.target.value ? so(e.target.value).toLocaleString('vi-VN') : '')} placeholder={`Khách trả (còn ${vnd(tongDon(xem) - xem.daThu)})`} aria-label="Số tiền thu nợ" />
                <button className={nut} disabled={so(tra) <= 0}>Thu nợ</button>
              </form>
            )}
            {xem.trangThai === 'xong' && (xacNhanHuy ? (
              <div className="rounded-lg bg-rose-500/10 p-3 text-rose-700 dark:text-rose-300">
                Huỷ đơn sẽ trả {xem.dong.reduce((s, x) => s + x.sl, 0)} món về kho và bỏ {vnd(xem.daThu)} khỏi sổ quỹ.
                <div className="flex gap-2 mt-2">
                  <button type="button" className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-sm" onClick={() => void huyDon(xem.id).then(() => { xong(`Đã huỷ ${xem.so}, hàng đã về kho.`); dong(); }, (e) => setLoiDuyet(e instanceof Error ? e.message : String(e)))}>Xác nhận huỷ</button>
                  <button type="button" className={nutVien} onClick={() => setXacNhanHuy(false)}>Thôi</button>
                </div>
              </div>
            ) : <button type="button" className="justify-self-start text-sm text-rose-600" onClick={() => setXacNhanHuy(true)}>Huỷ đơn…</button>)}
          </div>
        )}
      </Hop>
    </div>
  );
}

/** Nút nhập file xuất đơn của Shopee / TikTok Shop / bảng bán ngoài → đơn chờ duyệt. */
function NhapExcel({ xong }: { xong: (t: string) => void }) {
  const [dang, setDang] = useState(false);
  const chon = async (f?: File) => {
    if (!f) return;
    setDang(true);
    try {
      const k = await nhapDonExcel(await docExcel(f));
      xong(`${k.nguon}: thêm ${k.moi} đơn${k.huy ? ` (${k.huy} đơn huỷ)` : ''}${k.trung ? `, bỏ ${k.trung} đơn đã nhập trước` : ''}${k.khongKhop ? `, ${k.khongKhop} món chưa khớp sản phẩm trong kho` : ''}. Duyệt đơn để trừ kho.`);
    } catch (e) { xong(e instanceof Error ? e.message : String(e)); }
    setDang(false);
  };
  return (
    <label className={nutVien + ' cursor-pointer'} title="File xuất đơn từ Shopee, TikTok Shop, hoặc bảng tự làm (Mã đơn, Tên khách, SĐT, Sản phẩm, Số lượng, Giá)">
      <i className={dang ? 'ri-loader-4-line animate-spin' : 'ri-file-excel-2-line'} /> {dang ? 'Đang nhập...' : 'Nhập Excel'}
      <input type="file" accept=".xlsx,.xlsm,.xls" className="hidden" disabled={dang} onChange={(e) => { void chon(e.target.files?.[0]); e.target.value = ''; }} />
    </label>
  );
}
