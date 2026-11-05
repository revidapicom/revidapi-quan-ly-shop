import { useCallback, useEffect, useMemo, useState } from 'react';
import KhungUngDung from './KhungUngDung';
import {
  docHet, luuSanPham, xoaSanPham, taoId, vnd, nhapKho, kiemKho, xuatHuy, TEN_PHIEU,
  type SanPham, type PhieuKho,
  sapHet as canNhap,
} from '../../../lib/erp-db';
import { o, the, nut, nutVien, nutNho, nhan, ChiSo, Tabs, Trong, Bang, Hop, SaoLuu, boDau, so, ngayVN } from './erp-ui';

/**
 * Kho hàng — học ERPNext (Item + Stock Ledger, giá vốn bình quân gia quyền) và
 * KiotViet/Sapo (danh mục hàng, nhập hàng, kiểm kho, xuất huỷ). Dữ liệu ở trình duyệt.
 */
type Tab = 'hang' | 'nhap' | 'so-kho' | 'kiem';
const spTrong = (): SanPham => ({ id: taoId(), ma: '', ten: '', dvt: 'cái', nhom: '', giaVon: 0, giaBan: 0, ton: 0, tonMin: 5, tao: Date.now(), sua: Date.now() });

export default function KhoHang() {
  const [tab, setTab] = useState<Tab>('hang');
  const [sp, setSp] = useState<SanPham[]>([]);
  const [pk, setPk] = useState<PhieuKho[]>([]);
  const [sua, setSua] = useState<SanPham | null>(null);
  const [tim, setTim] = useState('');
  const [nhom, setNhom] = useState('');
  const [loi, setLoi] = useState('');
  const [bao, setBao] = useState('');

  const tai = useCallback(async () => {
    const [a, b] = await Promise.all([docHet<SanPham>('sanPham'), docHet<PhieuKho>('phieuKho')]);
    setSp(a.sort((x, y) => x.ma.localeCompare(y.ma) || x.ten.localeCompare(y.ten)));
    setPk(b.sort((x, y) => y.ngay.localeCompare(x.ngay) || y.tao - x.tao));
  }, []);
  useEffect(() => { void tai(); }, [tai]);

  const dsNhom = useMemo(() => [...new Set(sp.map((p) => p.nhom).filter(Boolean))].sort(), [sp]);
  const loc = useMemo(() => {
    const q = boDau(tim.trim());
    return sp.filter((p) => (!nhom || p.nhom === nhom) && (!q || boDau(p.ten + ' ' + p.ma).includes(q)));
  }, [sp, tim, nhom]);
  const giaTri = sp.reduce((s, p) => s + Math.max(0, p.ton) * p.giaVon, 0);
  const sapHet = sp.filter(canNhap);

  const luu = async () => {
    if (!sua) return;
    if (!sua.ten.trim()) { setLoi('Nhập tên hàng.'); return; }
    const ma = sua.ma.trim() || 'SP' + String(sp.length + 1).padStart(3, '0');
    if (sp.some((p) => p.id !== sua.id && p.ma.toLowerCase() === ma.toLowerCase())) { setLoi(`Mã "${ma}" đã có.`); return; }
    const moi = !sp.some((p) => p.id === sua.id);
    // Tồn đầu nhập khi tạo mã mới cũng ghi một dòng sổ kho để lịch sử khớp số tồn.
    try { await luuSanPham({ ...sua, ma, ten: sua.ten.trim() }); } catch (e) { setLoi(e instanceof Error ? e.message : String(e)); return; }
    setSua(null); setLoi(''); setBao(moi ? 'Đã thêm ' + sua.ten : 'Đã lưu ' + sua.ten); void tai();
  };
  const xoaSp = async (p: SanPham) => {
    if (pk.some((x) => x.spId === p.id && x.loai !== 'kiem')) { setBao(`"${p.ten}" đã có giao dịch, không xoá được — đặt tồn 0 nếu ngừng bán.`); return; }
    try { await xoaSanPham(p); } catch (e) { setBao(e instanceof Error ? e.message : String(e)); return; }
    setSua(null); setBao('Đã xoá ' + p.ten); void tai();
  };

  return (
    <KhungUngDung duong="/dashboard/ung-dung/kho-hang" tieuDe="Kho hàng" icon="ri-archive-line"
      mo="Danh mục hàng, nhập hàng, sổ kho từng mã, kiểm kho và xuất huỷ. Giá vốn tự tính bình quân sau mỗi lần nhập.">
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4 mb-5">
        <ChiSo icon="ri-box-3-line" mau="lam" nhan="Mã hàng" so={sp.length} phu={`${dsNhom.length} nhóm`} />
        <ChiSo icon="ri-stack-line" mau="tim" nhan="Tổng tồn" so={sp.reduce((s, p) => s + p.ton, 0).toLocaleString('vi-VN')} phu="đơn vị" />
        <ChiSo icon="ri-money-dollar-box-line" mau="xanh" nhan="Giá trị tồn (giá vốn)" so={vnd(giaTri)} />
        <ChiSo icon="ri-alarm-warning-line" mau={sapHet.length ? 'do' : 'vang'} nhan="Sắp hết hàng" so={sapHet.length} phu={sapHet.slice(0, 2).map((p) => p.ten).join(', ') || 'Ổn'} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
        <Tabs<Tab> chon={tab} dat={setTab} ds={[
          { id: 'hang', ten: 'Hàng hoá', icon: 'ri-list-check-2', dem: sp.length },
          { id: 'nhap', ten: 'Nhập hàng', icon: 'ri-inbox-archive-line' },
          { id: 'so-kho', ten: 'Sổ kho', icon: 'ri-book-2-line', dem: pk.length },
          { id: 'kiem', ten: 'Kiểm kho / Xuất huỷ', icon: 'ri-scales-3-line' },
        ]} />
        <SaoLuu xong={() => void tai()} />
      </div>
      {bao && <p className="mb-3 text-sm text-emerald-700 dark:text-emerald-400" role="status">{bao}</p>}

      {tab === 'hang' && (
        <div className={the}>
          <div className="p-3 flex flex-wrap gap-2 border-b border-gray-100 dark:border-gray-800">
            <div className="relative flex-1 min-w-[12rem]"><i className="ri-search-line absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input className={o + ' pl-9'} value={tim} onChange={(e) => setTim(e.target.value)} placeholder="Tìm tên hoặc mã hàng (gõ không dấu được)" /></div>
            <select className={o + ' w-auto'} value={nhom} onChange={(e) => setNhom(e.target.value)} aria-label="Lọc nhóm">
              <option value="">Mọi nhóm</option>{dsNhom.map((n) => <option key={n}>{n}</option>)}
            </select>
            <button type="button" className={nut} onClick={() => { setSua(spTrong()); setLoi(''); }}><i className="ri-add-line" />Thêm hàng</button>
          </div>
          {!sp.length ? (
            <Trong icon="ri-box-3-line" tieuDe="Chưa có mã hàng nào" mo="Thêm hàng đầu tiên, hoặc về trang chủ bấm “Nạp dữ liệu mẫu” để xem cách dùng.">
              <button type="button" className={nut} onClick={() => setSua(spTrong())}><i className="ri-add-line" />Thêm hàng</button>
            </Trong>
          ) : (
            <Bang dau={['Mã', 'Tên hàng', 'Nhóm', ['Giá vốn', 'phai'], ['Giá bán', 'phai'], ['Lãi/đv', 'phai'], ['Tồn', 'phai'], '']}>
              {loc.map((p) => {
                const lai = p.giaBan - p.giaVon;
                return (
                  <tr key={p.id}>
                    <td className="font-mono text-xs text-gray-500">{p.ma}</td>
                    <td className="font-medium text-gray-900 dark:text-gray-100 min-w-[10rem]">{p.ten}</td>
                    <td className="text-gray-500">{p.nhom || '—'}</td>
                    <td className="text-right tabular-nums">{vnd(p.giaVon)}</td>
                    <td className="text-right tabular-nums">{vnd(p.giaBan)}</td>
                    <td className={`text-right tabular-nums ${lai < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>{p.giaBan ? Math.round((lai / p.giaBan) * 100) + '%' : '—'}</td>
                    <td className="text-right tabular-nums whitespace-nowrap">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${p.ton <= 0 ? 'bg-rose-500/10 text-rose-600' : canNhap(p) ? 'bg-amber-500/10 text-amber-700' : 'bg-emerald-500/10 text-emerald-700'}`}>
                        {p.ton} {p.dvt}</span>
                    </td>
                    <td className="text-right whitespace-nowrap"><button type="button" className={nutNho} onClick={() => { setSua({ ...p }); setLoi(''); }}>Sửa</button></td>
                  </tr>
                );
              })}
            </Bang>
          )}
        </div>
      )}

      {tab === 'nhap' && <NhapHang sp={sp} xong={(t) => { setBao(t); void tai(); }} />}

      {tab === 'so-kho' && <SoKho sp={sp} pk={pk} />}

      {tab === 'kiem' && <KiemKho sp={sp} xong={(t) => { setBao(t); void tai(); }} />}

      <Hop mo={!!sua} dong={() => setSua(null)} tieuDe={sp.some((p) => p.id === sua?.id) ? 'Sửa hàng' : 'Thêm hàng'}>
        {sua && (
          <form className="grid grid-cols-2 gap-3" onSubmit={(e) => { e.preventDefault(); void luu(); }}>
            <label className="col-span-2"><span className={nhan}>Tên hàng *</span><input autoFocus className={o} value={sua.ten} onChange={(e) => setSua({ ...sua, ten: e.target.value })} placeholder="Áo thun cotton trắng size M" /></label>
            <label><span className={nhan}>Mã hàng</span><input className={o} value={sua.ma} onChange={(e) => setSua({ ...sua, ma: e.target.value })} placeholder="Tự đặt nếu bỏ trống" /></label>
            <label><span className={nhan}>Nhóm</span><input className={o} list="ds-nhom" value={sua.nhom} onChange={(e) => setSua({ ...sua, nhom: e.target.value })} placeholder="Quần áo" />
              <datalist id="ds-nhom">{dsNhom.map((n) => <option key={n} value={n} />)}</datalist></label>
            <label><span className={nhan}>Giá vốn</span><input inputMode="numeric" className={o} value={sua.giaVon ? sua.giaVon.toLocaleString('vi-VN') : ''} onChange={(e) => setSua({ ...sua, giaVon: so(e.target.value) })} /></label>
            <label><span className={nhan}>Giá bán</span><input inputMode="numeric" className={o} value={sua.giaBan ? sua.giaBan.toLocaleString('vi-VN') : ''} onChange={(e) => setSua({ ...sua, giaBan: so(e.target.value) })} /></label>
            <label><span className={nhan}>Đơn vị tính</span><input className={o} value={sua.dvt} onChange={(e) => setSua({ ...sua, dvt: e.target.value })} /></label>
            <label><span className={nhan}>Báo sắp hết khi tồn ≤ (0 = làm theo đơn)</span><input inputMode="numeric" className={o} value={sua.tonMin} onChange={(e) => setSua({ ...sua, tonMin: so(e.target.value) })} /></label>
            {!sp.some((p) => p.id === sua.id) && (
              <label className="col-span-2"><span className={nhan}>Tồn đầu (đang có trong kho)</span><input inputMode="numeric" className={o} value={sua.ton || ''} onChange={(e) => setSua({ ...sua, ton: so(e.target.value) })} placeholder="0" />
                <span className="text-xs text-gray-500 mt-1 block">Lần sau thêm hàng thì dùng tab Nhập hàng để giá vốn và sổ quỹ tự cập nhật.</span></label>
            )}
            {loi && <p className="col-span-2 text-sm text-rose-600" role="alert">{loi}</p>}
            <div className="col-span-2 flex justify-between gap-2 pt-1">
              {sp.some((p) => p.id === sua.id) ? <button type="button" className="text-sm text-rose-600" onClick={() => void xoaSp(sua)}>Xoá mã</button> : <span />}
              <div className="flex gap-2"><button type="button" className={nutVien} onClick={() => setSua(null)}>Huỷ</button><button className={nut}>Lưu</button></div>
            </div>
          </form>
        )}
      </Hop>
    </KhungUngDung>
  );
}

function NhapHang({ sp, xong }: { sp: SanPham[]; xong: (t: string) => void }) {
  const [id, setId] = useState('');
  const [sl, setSl] = useState('');
  const [gia, setGia] = useState('');
  const [tra, setTra] = useState(true);
  const [ncc, setNcc] = useState('');
  const [loi, setLoi] = useState('');
  const p = sp.find((x) => x.id === id);
  const soLuong = so(sl), donGia = so(gia);
  const tonMoi = p ? p.ton + soLuong : 0;
  const vonMoi = p && tonMoi > 0 ? Math.round((Math.max(0, p.ton) * p.giaVon + soLuong * donGia) / (Math.max(0, p.ton) + soLuong)) : 0;
  const gui = async () => {
    try { await nhapKho(id, soLuong, donGia, tra, ncc.trim()); xong(`Đã nhập ${soLuong} ${p?.dvt} ${p?.ten}${tra ? `, ghi chi ${vnd(soLuong * donGia)} vào sổ quỹ` : ''}.`); setSl(''); setGia(''); setLoi(''); }
    catch (e) { setLoi(e instanceof Error ? e.message : 'Lỗi'); }
  };
  if (!sp.length) return <div className={the}><Trong icon="ri-inbox-archive-line" tieuDe="Chưa có mã hàng" mo="Thêm hàng ở tab Hàng hoá trước, rồi quay lại nhập." /></div>;
  return (
    <div className="grid lg:grid-cols-[1fr_20rem] gap-4">
      <form className={`${the} p-5 grid sm:grid-cols-2 gap-3`} onSubmit={(e) => { e.preventDefault(); void gui(); }}>
        <label className="sm:col-span-2"><span className={nhan}>Hàng nhập *</span>
          <select className={o} value={id} onChange={(e) => { setId(e.target.value); const x = sp.find((y) => y.id === e.target.value); if (x) setGia(x.giaVon.toLocaleString('vi-VN')); }}>
            <option value="">Chọn mã hàng…</option>{sp.map((x) => <option key={x.id} value={x.id}>{x.ma} · {x.ten} (tồn {x.ton})</option>)}
          </select></label>
        <label><span className={nhan}>Số lượng *</span><input inputMode="numeric" className={o} value={sl} onChange={(e) => setSl(e.target.value)} placeholder="50" /></label>
        <label><span className={nhan}>Giá nhập / đơn vị</span><input inputMode="numeric" className={o} value={gia} onChange={(e) => setGia(e.target.value ? so(e.target.value).toLocaleString('vi-VN') : '')} /></label>
        <label className="sm:col-span-2"><span className={nhan}>Nhà cung cấp / ghi chú</span><input className={o} value={ncc} onChange={(e) => setNcc(e.target.value)} placeholder="Xưởng may Tân Bình, hoá đơn 0123" /></label>
        <label className="sm:col-span-2 flex items-center gap-2 text-sm text-gray-700 dark:text-gray-200"><input type="checkbox" checked={tra} onChange={(e) => setTra(e.target.checked)} className="accent-[#2f9e44] w-4 h-4" />Đã trả tiền — ghi phiếu chi “Nhập hàng” vào sổ quỹ</label>
        {loi && <p className="sm:col-span-2 text-sm text-rose-600" role="alert">{loi}</p>}
        <div className="sm:col-span-2"><button className={nut} disabled={!id || soLuong <= 0}><i className="ri-inbox-archive-line" />Nhập kho</button></div>
      </form>
      <aside className={`${the} p-5 text-sm`}>
        <div className="font-medium text-gray-900 dark:text-gray-100 mb-3">Sau khi nhập</div>
        {p ? (
          <dl className="grid grid-cols-[1fr_auto] gap-y-2 tabular-nums">
            <dt className="text-gray-500">Tồn</dt><dd>{p.ton} → <b>{tonMoi}</b> {p.dvt}</dd>
            <dt className="text-gray-500">Giá vốn</dt><dd>{vnd(p.giaVon)} → <b>{vnd(vonMoi || donGia)}</b></dd>
            <dt className="text-gray-500">Tiền hàng</dt><dd><b>{vnd(soLuong * donGia)}</b></dd>
            <dt className="text-gray-500">Lãi/đv mới</dt><dd>{vnd(p.giaBan - (vonMoi || donGia))}</dd>
          </dl>
        ) : <p className="text-gray-500">Chọn mã hàng để xem tồn và giá vốn mới.</p>}
        <p className="text-xs text-gray-500 mt-4 leading-relaxed">Giá vốn tính bình quân gia quyền: (tồn cũ × giá vốn cũ + số nhập × giá nhập) ÷ tồn mới — cách mặc định của ERPNext.</p>
      </aside>
    </div>
  );
}

function SoKho({ sp, pk }: { sp: SanPham[]; pk: PhieuKho[] }) {
  const [id, setId] = useState('');
  const [loai, setLoai] = useState('');
  const ten = new Map(sp.map((p) => [p.id, p]));
  const ds = pk.filter((x) => (!id || x.spId === id) && (!loai || x.loai === loai)).slice(0, 300);
  return (
    <div className={the}>
      <div className="p-3 flex flex-wrap gap-2 border-b border-gray-100 dark:border-gray-800">
        <select className={o + ' w-auto min-w-[12rem]'} value={id} onChange={(e) => setId(e.target.value)} aria-label="Lọc mã hàng">
          <option value="">Mọi mã hàng</option>{sp.map((p) => <option key={p.id} value={p.id}>{p.ma} · {p.ten}</option>)}
        </select>
        <select className={o + ' w-auto'} value={loai} onChange={(e) => setLoai(e.target.value)} aria-label="Lọc loại phiếu">
          <option value="">Mọi loại</option>{Object.entries(TEN_PHIEU).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      {!ds.length ? <Trong icon="ri-book-2-line" tieuDe="Chưa có biến động" mo="Mỗi lần nhập, bán, huỷ đơn, kiểm kho hay xuất huỷ đều ghi một dòng ở đây." /> : (
        <Bang dau={['Ngày', 'Loại', 'Hàng', ['SL', 'phai'], ['Tồn sau', 'phai'], ['Đơn giá', 'phai'], 'Ghi chú']}>
          {ds.map((x) => (
            <tr key={x.id}>
              <td className="whitespace-nowrap tabular-nums text-gray-500">{ngayVN(x.ngay)}</td>
              <td className="whitespace-nowrap"><span className={`text-xs px-2 py-0.5 rounded-full ${x.sl > 0 ? 'bg-emerald-500/10 text-emerald-700' : 'bg-rose-500/10 text-rose-600'}`}>{TEN_PHIEU[x.loai]}</span></td>
              <td className="min-w-[9rem]">{ten.get(x.spId)?.ten || '(đã xoá)'}</td>
              <td className={`text-right tabular-nums font-medium ${x.sl > 0 ? 'text-emerald-600' : 'text-rose-600'}`}>{x.sl > 0 ? '+' : ''}{x.sl}</td>
              <td className="text-right tabular-nums">{x.tonSau ?? '—'}</td>
              <td className="text-right tabular-nums">{vnd(x.gia)}</td>
              <td className="text-gray-500">{x.ghiChu}</td>
            </tr>
          ))}
        </Bang>
      )}
    </div>
  );
}

function KiemKho({ sp, xong }: { sp: SanPham[]; xong: (t: string) => void }) {
  const [dem, setDem] = useState<Record<string, string>>({});
  const [huy, setHuy] = useState({ id: '', sl: '', ly: 'Hàng lỗi' });
  const [loi, setLoi] = useState('');
  const lech = sp.filter((p) => dem[p.id] !== undefined && dem[p.id] !== '' && so(dem[p.id]) !== p.ton);
  const chot = async () => {
    try { for (const p of lech) await kiemKho(p.id, so(dem[p.id])); } catch (e) { setLoi(e instanceof Error ? e.message : String(e)); return; }
    setDem({}); xong(`Đã cân bằng ${lech.length} mã theo số đếm thực tế.`);
  };
  const xh = async () => {
    try { await xuatHuy(huy.id, so(huy.sl), huy.ly); xong('Đã xuất huỷ.'); setHuy({ ...huy, sl: '' }); setLoi(''); }
    catch (e) { setLoi(e instanceof Error ? e.message : 'Lỗi'); }
  };
  return (
    <div className="grid lg:grid-cols-[1fr_20rem] gap-4 items-start">
      <div className={the}>
        <div className="p-4 border-b border-gray-100 dark:border-gray-800 flex flex-wrap items-center justify-between gap-2">
          <div><div className="font-medium text-gray-900 dark:text-gray-100">Phiếu kiểm kho</div><div className="text-xs text-gray-500">Đếm hàng thật, gõ số vào cột “Thực tế”. Ô trống = không đổi.</div></div>
          <button type="button" className={nut} disabled={!lech.length} onClick={() => void chot()}><i className="ri-check-double-line" />Cân bằng {lech.length || ''} mã</button>
        </div>
        <Bang dau={['Hàng', ['Hệ thống', 'phai'], ['Thực tế', 'phai'], ['Lệch', 'phai'], ['Giá trị lệch', 'phai']]}>
          {sp.map((p) => {
            const v = dem[p.id]; const l = v === undefined || v === '' ? 0 : so(v) - p.ton;
            return (
              <tr key={p.id}>
                <td className="min-w-[9rem]">{p.ten}</td>
                <td className="text-right tabular-nums">{p.ton}</td>
                <td className="text-right"><input inputMode="numeric" aria-label={'Thực tế ' + p.ten} className={o + ' w-20 text-right py-1'} value={v ?? ''} onChange={(e) => setDem({ ...dem, [p.id]: e.target.value.replace(/[^\d]/g, '') })} /></td>
                <td className={`text-right tabular-nums ${l < 0 ? 'text-rose-600' : l > 0 ? 'text-emerald-600' : 'text-gray-400'}`}>{l > 0 ? '+' : ''}{l}</td>
                <td className="text-right tabular-nums">{l ? vnd(l * p.giaVon) : '—'}</td>
              </tr>
            );
          })}
        </Bang>
      </div>
      <form className={`${the} p-5 grid gap-3`} onSubmit={(e) => { e.preventDefault(); void xh(); }}>
        <div><div className="font-medium text-gray-900 dark:text-gray-100">Xuất huỷ</div><div className="text-xs text-gray-500">Hàng hỏng, hết hạn, mất — trừ tồn, không tính vào doanh thu.</div></div>
        <select className={o} value={huy.id} onChange={(e) => setHuy({ ...huy, id: e.target.value })} aria-label="Hàng xuất huỷ">
          <option value="">Chọn hàng…</option>{sp.map((p) => <option key={p.id} value={p.id}>{p.ten} (tồn {p.ton})</option>)}
        </select>
        <input inputMode="numeric" className={o} value={huy.sl} onChange={(e) => setHuy({ ...huy, sl: e.target.value })} placeholder="Số lượng" aria-label="Số lượng huỷ" />
        <input className={o} value={huy.ly} onChange={(e) => setHuy({ ...huy, ly: e.target.value })} aria-label="Lý do" />
        {loi && <p className="text-sm text-rose-600" role="alert">{loi}</p>}
        <button className="inline-flex justify-center items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm font-medium disabled:opacity-40" disabled={!huy.id || so(huy.sl) <= 0}><i className="ri-delete-bin-6-line" />Xuất huỷ</button>
      </form>
    </div>
  );
}
