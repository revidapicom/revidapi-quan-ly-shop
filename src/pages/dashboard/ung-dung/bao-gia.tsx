import { useEffect, useState } from 'react';
import KhungUngDung from './KhungUngDung';
import { lop, the } from './CongCuAI';
import { docHet, type LienHe } from '../../../lib/crm-db';

/** Báo giá / hoá đơn: chọn khách từ CRM, nhập dòng hàng, in ra PDF bằng hộp in của trình duyệt. */
type Dong = { ten: string; sl: number; gia: number };
type Shop = { ten: string; dc: string; sdt: string; stk: string; mst: string; email: string; logo: string };
/** Thu logo về tối đa 240px rồi lưu dạng data URL, để localStorage không đầy. */
const docLogo = (f: File) => new Promise<string>((ok) => { const a = new Image(); a.onload = () => { const k = Math.min(1, 240 / Math.max(a.width, a.height)), c = document.createElement('canvas'); c.width = a.width * k; c.height = a.height * k; c.getContext('2d')!.drawImage(a, 0, 0, c.width, c.height); ok(c.toDataURL('image/png')); URL.revokeObjectURL(a.src); }; a.src = URL.createObjectURL(f); });
const vnd = (n: number) => Math.round(n || 0).toLocaleString('vi-VN');
const doc = <T,>(k: string, mac: T): T => { try { return { ...mac, ...JSON.parse(localStorage.getItem(k) || '{}') }; } catch { return mac; } };

export default function BaoGia() {
  const [loai, setLoai] = useState<'BÁO GIÁ' | 'HOÁ ĐƠN'>('BÁO GIÁ');
  const [shop, setShop] = useState<Shop>(() => doc('bao-gia-shop', { ten: '', dc: '', sdt: '', stk: '', mst: '', email: '', logo: '' }));
  const [khach, setKhach] = useState({ ten: '', cty: '', sdt: '' });
  const [ds, setDs] = useState<LienHe[]>([]);
  const [dong, setDong] = useState<Dong[]>([{ ten: '', sl: 1, gia: 0 }]);
  const [vat, setVat] = useState(0);
  const [giam, setGiam] = useState(0);
  const [ghiChu, setGhiChu] = useState('Báo giá có hiệu lực 15 ngày.');
  const [so] = useState(() => 'BG' + new Date().toISOString().slice(2, 10).replace(/-/g, '') + '-' + Math.floor(Math.random() * 900 + 100));

  useEffect(() => { void docHet<LienHe>('lienHe').then((x) => setDs(x.sort((a, b) => a.ten.localeCompare(b.ten)))).catch(() => {}); }, []);
  useEffect(() => { try { localStorage.setItem('bao-gia-shop', JSON.stringify(shop)); } catch { /* bỏ qua */ } }, [shop]);

  const cong = dong.reduce((s, d) => s + d.sl * d.gia, 0);
  const sauGiam = Math.max(0, cong - giam), thue = sauGiam * vat / 100, tong = sauGiam + thue;
  const sua = (i: number, k: keyof Dong, x: string) => setDong(dong.map((d, j) => j === i ? { ...d, [k]: k === 'ten' ? x : Number(x) || 0 } : d));

  return (
    <KhungUngDung duong="/dashboard/ung-dung/bao-gia" tieuDe="Báo giá & hoá đơn" icon="ri-file-list-3-line"
      mo="Chọn khách từ CRM, nhập hàng, bấm In / Lưu PDF. Thông tin shop được nhớ cho lần sau. Không tốn token.">
      <style>{`@media print { body * { visibility: hidden !important; } #to-in, #to-in * { visibility: visible !important; } #to-in { position: absolute; left: 0; top: 0; width: 100%; padding: 0 !important; border: 0 !important; } }`}</style>
      <div className="grid xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-4">
        <div className={`${the} p-4 space-y-3 self-start text-sm text-gray-700 dark:text-gray-200`}>
          <div className="flex gap-2">{(['BÁO GIÁ', 'HOÁ ĐƠN'] as const).map((x) => (
            <button key={x} type="button" onClick={() => setLoai(x)} className={`px-3 py-1.5 rounded-lg border text-sm ${loai === x ? 'bg-[#2f9e44] text-white border-[#2f9e44]' : 'border-gray-200 dark:border-gray-700'}`}>{x === 'BÁO GIÁ' ? 'Báo giá' : 'Hoá đơn bán hàng'}</button>
          ))}</div>
          <fieldset className="grid sm:grid-cols-2 gap-2"><legend className="font-medium mb-1">Doanh nghiệp của bạn <span className="font-normal text-xs text-gray-500">(nhớ cho lần sau)</span></legend>
            <div className="sm:col-span-2 flex items-center gap-3">
              {shop.logo ? <img src={shop.logo} alt="Logo" className="w-14 h-14 object-contain rounded border border-gray-200 bg-white" /> : <span className="w-14 h-14 rounded border border-dashed border-gray-300 grid place-items-center text-gray-400"><i className="ri-image-add-line text-xl" /></span>}
              <label className="text-sm text-[#2f9e44] cursor-pointer">{shop.logo ? 'Đổi logo' : 'Tải logo lên'}<input type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void docLogo(f).then((logo) => setShop({ ...shop, logo })); }} /></label>
              {shop.logo && <button type="button" onClick={() => setShop({ ...shop, logo: '' })} className="text-sm text-gray-500">Bỏ logo</button>}
            </div>
            {([['ten', 'Tên công ty / cửa hàng'], ['mst', 'Mã số thuế'], ['dc', 'Địa chỉ'], ['sdt', 'SĐT'], ['email', 'Email'], ['stk', 'Số tài khoản · ngân hàng']] as const).map(([k, n]) => (
              <input key={k} aria-label={n} placeholder={n} value={shop[k]} onChange={(e) => setShop({ ...shop, [k]: e.target.value })} className={lop} />))}
          </fieldset>
          <fieldset className="grid sm:grid-cols-2 gap-2"><legend className="font-medium mb-1">Khách hàng</legend>
            {ds.length > 0 && (
              <select aria-label="Chọn từ CRM" className={`${lop} sm:col-span-2`} defaultValue="" onChange={(e) => { const l = ds.find((x) => x.id === e.target.value); if (l) setKhach({ ten: l.ten, cty: l.congTy, sdt: l.sdt }); }}>
                <option value="">— Chọn khách từ CRM ({ds.length}) —</option>{ds.map((l) => <option key={l.id} value={l.id}>{l.ten}{l.congTy ? ' · ' + l.congTy : ''}</option>)}
              </select>)}
            {([['ten', 'Tên khách'], ['cty', 'Công ty'], ['sdt', 'SĐT']] as const).map(([k, n]) => (
              <input key={k} aria-label={n} placeholder={n} value={khach[k]} onChange={(e) => setKhach({ ...khach, [k]: e.target.value })} className={lop} />))}
          </fieldset>
          <fieldset className="space-y-2"><legend className="font-medium mb-1">Hàng hoá, dịch vụ</legend>
            {dong.map((d, i) => (
              <div key={i} className="grid grid-cols-[1fr_4rem_7rem_2rem] gap-1.5">
                <input aria-label="Tên hàng" placeholder="Tên hàng" value={d.ten} onChange={(e) => sua(i, 'ten', e.target.value)} className={lop} />
                <input aria-label="Số lượng" type="number" min={0} value={d.sl} onChange={(e) => sua(i, 'sl', e.target.value)} className={lop} />
                <input aria-label="Đơn giá" type="number" min={0} step={1000} value={d.gia} onChange={(e) => sua(i, 'gia', e.target.value)} className={lop} />
                <button type="button" aria-label="Xoá dòng" onClick={() => setDong(dong.length > 1 ? dong.filter((_, j) => j !== i) : dong)} className="text-gray-400 hover:text-red-500"><i className="ri-close-line" /></button>
              </div>))}
            <button type="button" onClick={() => setDong([...dong, { ten: '', sl: 1, gia: 0 }])} className="text-[#2f9e44] text-sm"><i className="ri-add-line" /> Thêm dòng</button>
          </fieldset>
          <div className="grid grid-cols-2 gap-2">
            <label>Giảm giá (đ)<input type="number" min={0} step={1000} value={giam} onChange={(e) => setGiam(Number(e.target.value) || 0)} className={`${lop} mt-1`} /></label>
            <label>VAT %<select value={vat} onChange={(e) => setVat(Number(e.target.value))} className={`${lop} mt-1`}>{[0, 5, 8, 10].map((x) => <option key={x} value={x}>{x}%</option>)}</select></label>
          </div>
          <label className="block">Ghi chú<textarea rows={2} value={ghiChu} onChange={(e) => setGhiChu(e.target.value)} className={`${lop} mt-1`} /></label>
          <button type="button" onClick={() => window.print()} className="w-full px-4 py-2.5 rounded-lg bg-[#2f9e44] text-white font-medium"><i className="ri-printer-line mr-1" />In / Lưu PDF</button>
          <p className="text-xs text-gray-500">Đây là chứng từ nội bộ, không thay hoá đơn điện tử theo quy định thuế.</p>
        </div>

        <div id="to-in" className="rounded-2xl border border-gray-200 bg-white text-gray-900 p-8 self-start text-sm shadow-sm">
          <div className="flex justify-between gap-4">
            <div className="flex gap-3 items-start">{shop.logo && <img src={shop.logo} alt="" className="w-16 h-16 object-contain" />}<div><div className="text-lg font-bold">{shop.ten || 'Tên công ty của bạn'}</div>{shop.mst && <div className="text-gray-600">MST: {shop.mst}</div>}<div className="text-gray-600">{shop.dc}</div><div className="text-gray-600">{[shop.sdt, shop.email].filter(Boolean).join(' · ')}</div></div></div>
            <div className="text-right"><div className="text-2xl font-bold text-[#2f9e44] tracking-wide">{loai}</div><div className="text-gray-600">Số: {so}</div><div className="text-gray-600">Ngày {new Date().toLocaleDateString('vi-VN')}</div></div>
          </div>
          <div className="mt-6 rounded-lg bg-gray-50 p-3"><div className="text-xs uppercase tracking-wider text-gray-500">Gửi</div><div className="font-medium">{khach.ten || '—'}</div><div className="text-gray-600">{[khach.cty, khach.sdt].filter(Boolean).join(' · ')}</div></div>
          <div className="overflow-x-auto mt-5"><table className="w-full tabular-nums">
            <thead><tr className="border-b-2 border-gray-800 text-left"><th className="py-2 w-8">#</th><th>Hàng hoá</th><th className="text-right">SL</th><th className="text-right">Đơn giá</th><th className="text-right">Thành tiền</th></tr></thead>
            <tbody>{dong.filter((d) => d.ten || d.gia).map((d, i) => (
              <tr key={i} className="border-b border-gray-200"><td className="py-2">{i + 1}</td><td>{d.ten}</td><td className="text-right">{d.sl}</td><td className="text-right">{vnd(d.gia)}</td><td className="text-right">{vnd(d.sl * d.gia)}</td></tr>))}</tbody>
          </table></div>
          <dl className="ml-auto mt-4 w-full max-w-xs space-y-1 tabular-nums">
            <div className="flex justify-between"><dt>Cộng</dt><dd>{vnd(cong)}</dd></div>
            {giam > 0 && <div className="flex justify-between"><dt>Giảm giá</dt><dd>− {vnd(giam)}</dd></div>}
            {vat > 0 && <div className="flex justify-between"><dt>VAT {vat}%</dt><dd>{vnd(thue)}</dd></div>}
            <div className="flex justify-between border-t border-gray-800 pt-1 text-base font-bold"><dt>Tổng thanh toán</dt><dd>{vnd(tong)} đ</dd></div>
          </dl>
          {shop.stk && <p className="mt-5">Chuyển khoản: <b>{shop.stk}</b> — nội dung: {so}</p>}
          {ghiChu && <p className="mt-2 text-gray-600 whitespace-pre-line">{ghiChu}</p>}
        </div>
      </div>
    </KhungUngDung>
  );
}
