import { useCallback, useEffect, useMemo, useState } from 'react';
import KhungUngDung from './KhungUngDung';
import {
  docHet, ghiPhieu, xoaPhieu, taoId, homNay, vnd, soQuy, congNoKhach, docQuyDau, luuQuyDau, HANG_MUC_THU, HANG_MUC_CHI, docVai, luuVai, docKhoaSo, khoaSo,
  type ThuChi, type DonHang, type NhatKy, type VaiTro,
} from '../../../lib/erp-db';
import { o, the, nut, nutNho, nhan, ChiSo, Tabs, Trong, Bang, Hop, so, ngayVN } from './erp-ui';

/**
 * Thu chi — sổ quỹ kiểu Sapo (tồn cuối = tồn đầu + thu − chi, xem theo kỳ) và
 * báo cáo công nợ khách (nợ đầu kỳ, tăng, giảm, cuối kỳ; KiotViet xếp khách nợ nhiều nhất lên đầu).
 */
type Tab = 'quy' | 'no' | 'kiem-soat';
const KY: { id: string; ten: string; tinh: () => [string, string] }[] = [
  { id: 'hom-nay', ten: 'Hôm nay', tinh: () => [homNay(), homNay()] },
  { id: '7-ngay', ten: '7 ngày', tinh: () => [luiNgay(6), homNay()] },
  { id: 'thang', ten: 'Tháng này', tinh: () => [homNay().slice(0, 8) + '01', homNay()] },
  { id: 'thang-truoc', ten: 'Tháng trước', tinh: () => { const d = new Date(); const dau = new Date(d.getFullYear(), d.getMonth() - 1, 1), cuoi = new Date(d.getFullYear(), d.getMonth(), 0); return [iso(dau), iso(cuoi)]; } },
  { id: 'tat-ca', ten: 'Từ đầu', tinh: () => ['2000-01-01', homNay()] },
];
function iso(d: Date) { return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }
function luiNgay(n: number) { return iso(new Date(Date.now() - n * 86400000)); }

export default function ThuChiTrang() {
  const [tab, setTab] = useState<Tab>('quy');
  const [tc, setTc] = useState<ThuChi[]>([]);
  const [dh, setDh] = useState<DonHang[]>([]);
  const [ky, setKy] = useState('thang');
  const [loai, setLoai] = useState<'' | 'thu' | 'chi'>('');
  const [moi, setMoi] = useState<ThuChi | null>(null);
  const [quyDau, setQuyDau] = useState(docQuyDau);
  const [suaDau, setSuaDau] = useState(false);
  const [bao, setBao] = useState('');

  const tai = useCallback(async () => {
    const [a, b] = await Promise.all([docHet<ThuChi>('thuChi'), docHet<DonHang>('donHang')]);
    setTc(a); setDh(b);
  }, []);
  useEffect(() => { void tai(); }, [tai]);

  const [tu, den] = KY.find((k) => k.id === ky)!.tinh();
  const q = useMemo(() => soQuy(tc, tu, den, quyDau), [tc, tu, den, quyDau]);
  const no = useMemo(() => congNoKhach(dh, tc, tu, den), [dh, tc, tu, den]);
  const dong = q.dong.filter((c) => !loai || c.loai === loai).reverse();
  const theoMuc = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of q.dong) if (c.loai === 'chi') m.set(c.hangMuc, (m.get(c.hangMuc) || 0) + c.soTien);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [q]);

  const luu = async () => {
    if (!moi || moi.soTien <= 0) return;
    try { await ghiPhieu(moi); } catch (e) { setBao(e instanceof Error ? e.message : String(e)); return; }
    setBao(`Đã ghi phiếu ${moi.loai} ${vnd(moi.soTien)}.`); setMoi(null); void tai();
  };
  const phieu = (l: 'thu' | 'chi'): ThuChi => ({ id: taoId(), ngay: homNay(), loai: l, soTien: 0, hangMuc: l === 'thu' ? HANG_MUC_THU[2] : HANG_MUC_CHI[0], ghiChu: '', tao: 0 });

  return (
    <KhungUngDung duong="/dashboard/ung-dung/thu-chi" tieuDe="Thu chi & công nợ" icon="ri-wallet-3-line"
      mo="Sổ quỹ tiền mặt + ngân hàng: đơn bán tự ghi thu, nhập hàng tự ghi chi. Thêm phiếu cho tiền mặt bằng, quảng cáo, lương…">
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4 mb-5">
        <ChiSo icon="ri-safe-2-line" mau="lam" nhan="Tồn quỹ đầu kỳ" so={vnd(q.dauKy)} phu={ngayVN(tu)} />
        <ChiSo icon="ri-arrow-down-circle-line" mau="xanh" nhan="Tổng thu" so={vnd(q.thu)} />
        <ChiSo icon="ri-arrow-up-circle-line" mau="do" nhan="Tổng chi" so={vnd(q.chi)} />
        <ChiSo icon="ri-wallet-3-line" mau="tim" nhan="Tồn quỹ cuối kỳ" so={vnd(q.cuoiKy)} phu={`= đầu + thu − chi`} />
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-1">
        <Tabs<Tab> chon={tab} dat={setTab} ds={[
          { id: 'quy', ten: 'Sổ quỹ', icon: 'ri-book-open-line', dem: q.dong.length },
          { id: 'no', ten: 'Công nợ khách', icon: 'ri-hand-coin-line', dem: no.filter((k) => k.cuoi > 0).length },
          { id: 'kiem-soat', ten: 'Khoá sổ & nhật ký', icon: 'ri-shield-check-line' },
        ]} />
        <div className="flex gap-1 flex-wrap mb-4 sm:ml-auto" role="group" aria-label="Kỳ">
          {KY.map((k) => <button key={k.id} type="button" onClick={() => setKy(k.id)} aria-pressed={ky === k.id}
            className={`px-2.5 py-1 rounded-full text-xs border ${ky === k.id ? 'border-[#2f9e44] bg-[#2f9e44]/10 text-[#2f9e44] font-medium' : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300'}`}>{k.ten}</button>)}
        </div>
      </div>
      {bao && <p className="mb-3 text-sm text-emerald-700 dark:text-emerald-400" role="status">{bao}</p>}

      {tab === 'quy' && (
        <div className="grid lg:grid-cols-[1fr_18rem] gap-4 items-start">
          <div className={the}>
            <div className="p-3 flex flex-wrap gap-2 border-b border-gray-100 dark:border-gray-800">
              <button type="button" className={nut} onClick={() => setMoi(phieu('thu'))}><i className="ri-add-line" />Phiếu thu</button>
              <button type="button" className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm font-medium" onClick={() => setMoi(phieu('chi'))}><i className="ri-subtract-line" />Phiếu chi</button>
              <select className={o + ' w-auto ml-auto'} value={loai} onChange={(e) => setLoai(e.target.value as '' | 'thu' | 'chi')} aria-label="Lọc thu chi">
                <option value="">Thu và chi</option><option value="thu">Chỉ thu</option><option value="chi">Chỉ chi</option>
              </select>
            </div>
            {!dong.length ? <Trong icon="ri-book-open-line" tieuDe="Kỳ này chưa có thu chi" mo="Đơn bán và phiếu nhập hàng tự ghi vào đây. Chọn kỳ khác hoặc thêm phiếu." /> : (
              <Bang dau={['Ngày', 'Hạng mục', 'Diễn giải', ['Thu', 'phai'], ['Chi', 'phai'], ['Tồn quỹ', 'phai'], '']}>
                {dong.slice(0, 400).map((c) => (
                  <tr key={c.id}>
                    <td className="tabular-nums text-gray-500 whitespace-nowrap">{ngayVN(c.ngay)}</td>
                    <td className="whitespace-nowrap"><span className={`text-xs px-2 py-0.5 rounded-full ${c.loai === 'thu' ? 'bg-emerald-500/10 text-emerald-700' : 'bg-rose-500/10 text-rose-600'}`}>{c.hangMuc}</span></td>
                    <td className="text-gray-600 dark:text-gray-300 min-w-[10rem]">{c.ghiChu}</td>
                    <td className="text-right tabular-nums text-emerald-600">{c.loai === 'thu' ? vnd(c.soTien) : ''}</td>
                    <td className="text-right tabular-nums text-rose-600">{c.loai === 'chi' ? vnd(c.soTien) : ''}</td>
                    <td className="text-right tabular-nums font-medium">{vnd(c.du)}</td>
                    <td className="text-right">{!c.donId && <button type="button" className={nutNho} aria-label="Xoá phiếu" onClick={() => void xoaPhieu(c).then(tai, (e) => setBao(e instanceof Error ? e.message : String(e)))}><i className="ri-delete-bin-line" /></button>}</td>
                  </tr>
                ))}
              </Bang>
            )}
          </div>
          <aside className="grid gap-4">
            <div className={`${the} p-4`}>
              <div className="flex items-center justify-between"><span className="text-sm font-medium text-gray-900 dark:text-gray-100">Số dư ban đầu</span>
                <button type="button" className={nutNho} onClick={() => setSuaDau(!suaDau)}>{suaDau ? 'Xong' : 'Sửa'}</button></div>
              {suaDau
                ? <input autoFocus inputMode="numeric" className={o + ' mt-2'} value={quyDau ? quyDau.toLocaleString('vi-VN') : ''} onChange={(e) => { const n = so(e.target.value); setQuyDau(n); luuQuyDau(n); }} placeholder="Tiền có sẵn khi bắt đầu dùng" aria-label="Số dư ban đầu" />
                : <div className="text-lg font-semibold tabular-nums mt-1">{vnd(quyDau)}</div>}
              <p className="text-xs text-gray-500 mt-2">Tiền mặt + tài khoản lúc bắt đầu ghi sổ. Đặt một lần để số tồn quỹ khớp thực tế.</p>
            </div>
            <div className={`${the} p-4`}>
              <div className="text-sm font-medium text-gray-900 dark:text-gray-100 mb-3">Chi theo hạng mục</div>
              {!theoMuc.length ? <p className="text-sm text-gray-500">Kỳ này chưa chi.</p> : theoMuc.map(([m, v]) => (
                <div key={m} className="mb-2.5">
                  <div className="flex justify-between text-xs mb-1"><span>{m}</span><span className="tabular-nums text-gray-500">{vnd(v)}</span></div>
                  <div className="h-1.5 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden"><div className="h-full rounded-full bg-rose-500/70" style={{ width: `${Math.max(3, (v / theoMuc[0][1]) * 100)}%` }} /></div>
                </div>
              ))}
            </div>
          </aside>
        </div>
      )}

      {tab === 'no' && (
        <div className={the}>
          {!no.length ? <Trong icon="ri-hand-coin-line" tieuDe="Không có công nợ trong kỳ" mo="Đơn chọn thanh toán “Công nợ” hoặc khách trả thiếu sẽ hiện ở đây." /> : (
            <Bang dau={['Khách', ['Nợ đầu kỳ', 'phai'], ['Phát sinh tăng', 'phai'], ['Đã trả', 'phai'], ['Nợ cuối kỳ', 'phai']]}>
              {no.map((k) => (
                <tr key={k.khoa}>
                  <td className="min-w-[9rem]"><div className="font-medium text-gray-900 dark:text-gray-100">{k.ten}</div><div className="text-xs text-gray-500">{k.sdt} {k.don ? `· ${k.don} đơn nợ` : ''}</div></td>
                  <td className="text-right tabular-nums">{vnd(k.dau)}</td>
                  <td className="text-right tabular-nums text-orange-600">{k.tang ? '+' + vnd(k.tang) : '—'}</td>
                  <td className="text-right tabular-nums text-emerald-600">{k.giam ? '−' + vnd(k.giam) : '—'}</td>
                  <td className="text-right tabular-nums font-semibold">{vnd(k.cuoi)}</td>
                </tr>
              ))}
            </Bang>
          )}
          <p className="p-3 text-xs text-gray-500 border-t border-gray-100 dark:border-gray-800">Thu nợ: mở đơn ở trang Đơn bán hàng → Danh sách đơn → lọc “Còn nợ” → Thu nợ. Tiền thu tự vào sổ quỹ.</p>
        </div>
      )}

      {tab === 'kiem-soat' && <KiemSoat />}

      <Hop mo={!!moi} dong={() => setMoi(null)} tieuDe={moi?.loai === 'thu' ? 'Phiếu thu' : 'Phiếu chi'}>
        {moi && (
          <form className="grid grid-cols-2 gap-3" onSubmit={(e) => { e.preventDefault(); void luu(); }}>
            <label className="col-span-2"><span className={nhan}>Số tiền *</span><input autoFocus inputMode="numeric" className={o + ' text-lg'} value={moi.soTien ? moi.soTien.toLocaleString('vi-VN') : ''} onChange={(e) => setMoi({ ...moi, soTien: so(e.target.value) })} /></label>
            <label><span className={nhan}>Hạng mục</span><select className={o} value={moi.hangMuc} onChange={(e) => setMoi({ ...moi, hangMuc: e.target.value })}>
              {(moi.loai === 'thu' ? HANG_MUC_THU : HANG_MUC_CHI).map((h) => <option key={h}>{h}</option>)}</select></label>
            <label><span className={nhan}>Ngày</span><input type="date" className={o} value={moi.ngay} onChange={(e) => setMoi({ ...moi, ngay: e.target.value || homNay() })} /></label>
            <label className="col-span-2"><span className={nhan}>Diễn giải</span><input className={o} value={moi.ghiChu} onChange={(e) => setMoi({ ...moi, ghiChu: e.target.value })} placeholder={moi.loai === 'chi' ? 'Chạy quảng cáo Facebook tuần 3' : 'Thu tiền thanh lý kệ'} /></label>
            <div className="col-span-2 flex justify-end"><button className={nut} disabled={moi.soTien <= 0}>Ghi phiếu</button></div>
          </form>
        )}
      </Hop>
    </KhungUngDung>
  );
}

/** Vai trò trên máy này, mốc khoá sổ và nhật ký thao tác (mới nhất trước). */
function KiemSoat() {
  const [vai, setVai] = useState<VaiTro>(docVai);
  const [khoa, setKhoa] = useState(docKhoaSo);
  const [nk, setNk] = useState<NhatKy[]>([]);
  const [loi, setLoi] = useState('');
  const [loc, setLoc] = useState('');
  const tai = useCallback(async () => setNk((await docHet<NhatKy>('nhatKy')).sort((a, b) => b.luc - a.luc)), []);
  useEffect(() => { void tai(); }, [tai]);
  const cuoiThangTruoc = (() => { const d = new Date(); return iso(new Date(d.getFullYear(), d.getMonth(), 0)); })();
  const datKhoa = async (den: string) => {
    try { await khoaSo(den); setKhoa(den); setLoi(''); void tai(); } catch (e) { setLoi(e instanceof Error ? e.message : String(e)); }
  };
  const ds = nk.filter((x) => !loc || x.viec === loc);
  return (
    <div className="grid gap-4">
      <div className={the + ' p-4 grid gap-4 sm:grid-cols-2'}>
        <div>
          <span className={nhan}>Ai đang dùng máy này</span>
          <select className={o} value={vai} onChange={(e) => { const v = e.target.value as VaiTro; luuVai(v); setVai(v); }}>
            <option value="chu">Chủ cửa hàng — làm được mọi việc</option>
            <option value="nhan-vien">Nhân viên — tạo đơn, thu nợ, nhập hàng</option>
          </select>
          <p className="mt-1 text-xs text-gray-500">Nhân viên không huỷ đơn, kiểm kho, xuất huỷ, sửa giá vốn, xoá phiếu hay khoá sổ.</p>
        </div>
        <div>
          <span className={nhan}>Khoá sổ đến hết ngày</span>
          <div className="flex gap-2">
            <input type="date" className={o} value={khoa} disabled={vai !== 'chu'} onChange={(e) => void datKhoa(e.target.value)} aria-label="Ngày khoá sổ" />
            {khoa !== cuoiThangTruoc && <button type="button" className={nutNho + ' whitespace-nowrap'} disabled={vai !== 'chu'} onClick={() => void datKhoa(cuoiThangTruoc)}>Khoá tháng trước</button>}
          </div>
          <p className="mt-1 text-xs text-gray-500">{khoa ? `Đơn, phiếu thu chi, nhập/xuất kho đến ${ngayVN(khoa)} không thêm, sửa, huỷ được nữa.` : 'Chưa khoá kỳ nào. Chốt số cuối tháng xong thì khoá để không ai sửa lùi.'}</p>
        </div>
        {loi && <p className="sm:col-span-2 text-sm text-rose-600" role="alert">{loi}</p>}
      </div>
      <div className={the}>
        <div className="p-3 flex flex-wrap gap-2 items-center border-b border-gray-100 dark:border-gray-800">
          <b className="text-sm">Nhật ký thao tác</b><span className="text-xs text-gray-500">{nk.length.toLocaleString('vi-VN')} dòng</span>
          <select className={o + ' sm:w-48 sm:ml-auto'} value={loc} onChange={(e) => setLoc(e.target.value)} aria-label="Lọc việc">
            <option value="">Mọi việc</option>{[...new Set(nk.map((x) => x.viec))].map((v) => <option key={v}>{v}</option>)}
          </select>
        </div>
        {!ds.length ? <Trong icon="ri-shield-check-line" tieuDe="Chưa có thao tác nào" mo="Mỗi lần tạo/huỷ đơn, thu nợ, nhập, kiểm kho, sửa giá vốn đều ghi một dòng ở đây." /> : (
          <Bang dau={['Lúc', 'Ai', 'Việc', 'Chi tiết']}>
            {ds.slice(0, 300).map((x) => (
              <tr key={x.id}>
                <td className="whitespace-nowrap tabular-nums text-xs">{new Date(x.luc).toLocaleString('vi-VN')}</td>
                <td className="text-xs">{x.vai === 'chu' ? 'Chủ' : 'Nhân viên'}</td>
                <td className="font-medium whitespace-nowrap">{x.viec}</td>
                <td className="text-gray-600 dark:text-gray-300">{x.chiTiet}</td>
              </tr>
            ))}
          </Bang>
        )}
      </div>
    </div>
  );
}
