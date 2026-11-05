import { useEffect, useState } from 'react';
import KhungUngDung from './KhungUngDung';
import { lop, the } from './CongCuAI';
import { docHet, ghi, type SanPham } from '../../../lib/erp-db';

/**
 * Giá niêm yết sao cho sau mọi khoản sàn/quảng cáo/hoàn hàng vẫn còn đúng lãi mong muốn.
 * Khoản theo % giá bán: phí sàn, thanh toán, thuế, voucher, quảng cáo, affiliate.
 * Khoản cố định mỗi đơn: vốn, đóng gói, ship shop chịu, phí cố định sàn, và phần lỗ đơn hoàn chia đều lên đơn thành công.
 */
type San = { ten: string; phi: number; tt: number; coDinh: number };
const SAN: Record<string, San> = {
  shopee: { ten: 'Shopee', phi: 14, tt: 5, coDinh: 3000 }, tiktok: { ten: 'TikTok Shop', phi: 12, tt: 5, coDinh: 3000 },
  lazada: { ten: 'Lazada', phi: 13, tt: 5, coDinh: 0 }, web: { ten: 'Website (cổng thanh toán)', phi: 0, tt: 2, coDinh: 0 },
  le: { ten: 'Bán trực tiếp / Facebook', phi: 0, tt: 0, coDinh: 0 },
};
const vnd = (n: number) => (Number.isFinite(n) ? Math.round(n) : 0).toLocaleString('vi-VN') + ' đ';
const tron = (n: number) => Math.ceil((n - 900) / 1000) * 1000 + 900; // 158.900 kiểu giá bán lẻ

type V = { von: number; dongGoi: number; ship: number; san: string; phi: number; tt: number; coDinh: number; thue: number; voucher: number;
  qc: number; aff: number; hoan: number; phiHoan: number; lai: number; kieuLai: string; dangBan: number };

/** Tính cho một bộ thông số: giá đề xuất, giá hoà vốn, lãi thật ở một giá bất kỳ. */
function tinh(v: V) {
  const hoanMoiDon = v.hoan < 100 ? (v.hoan / (100 - v.hoan)) * (v.phiHoan + v.dongGoi) : Infinity;
  const coDinh = v.von + v.dongGoi + v.ship + v.coDinh + hoanMoiDon;
  const pt = (v.phi + v.tt + v.thue + v.voucher + v.qc + v.aff) / 100;
  const g = v.kieuLai === 'pt' ? coDinh / (1 - pt - v.lai / 100) : (coDinh + v.lai) / (1 - pt);
  const hong = !(g > 0) || !Number.isFinite(g) || pt + (v.kieuLai === 'pt' ? v.lai / 100 : 0) >= 1;
  const laiO = (gia: number) => gia - gia * pt - coDinh;
  return { coDinh, hoanMoiDon, pt, g, hong, gNiem: hong ? 0 : tron(g), hoaVon: pt < 1 ? coDinh / (1 - pt) : 0, laiO };
}

export default function TinhGia() {
  const [v, setV] = useState<V>({ von: 80000, dongGoi: 5000, ship: 0, san: 'shopee', ...SAN.shopee, thue: 1.5, voucher: 0,
    qc: 0, aff: 0, hoan: 3, phiHoan: 30000, lai: 30, kieuLai: 'pt', dangBan: 0 });
  const [sp, setSp] = useState<SanPham[]>([]), [spId, setSpId] = useState(''), [bao, setBao] = useState('');
  useEffect(() => { docHet<SanPham>('sanPham').then((d) => setSp(d.sort((a, b) => a.ten.localeCompare(b.ten)))).catch(() => {}); }, []);
  const d = (k: keyof V, x: string | number) => setV({ ...v, [k]: typeof v[k] === 'number' ? Number(x) || 0 : x });
  const r = tinh(v);
  const { gNiem } = r;
  const laiThat = r.laiO(gNiem);
  const so = (k: keyof V, nhan: string, buoc = 1000, goiY?: string) => (
    <label className="block text-sm text-gray-700 dark:text-gray-200" title={goiY}>{nhan}
      <input type="number" min={0} step={buoc} value={v[k] as number} onChange={(e) => d(k, e.target.value)} className={`${lop} mt-1 tabular-nums`} />
    </label>
  );
  const chonSp = (id: string) => {
    setSpId(id); setBao('');
    const p = sp.find((x) => x.id === id); if (p) setV({ ...v, von: p.giaVon, dangBan: p.giaBan });
  };
  async function luuGia() {
    const p = sp.find((x) => x.id === spId); if (!p || !gNiem) return;
    const moi = { ...p, giaBan: gNiem, sua: Date.now() }; await ghi('sanPham', moi);
    setSp(sp.map((x) => (x.id === p.id ? moi : x))); setV({ ...v, dangBan: gNiem }); setBao(`Đã lưu giá ${vnd(gNiem)} cho "${p.ten}".`);
  }
  const nhom = (t: string) => <div className="sm:col-span-2 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 pt-2">{t}</div>;
  const dong = (k: string, x: number, dam = false) => (
    <div key={k} className={`flex justify-between ${dam ? 'font-semibold text-gray-900 dark:text-gray-100' : 'text-gray-700 dark:text-gray-200'}`}><dt>{k}</dt><dd>− {vnd(x)}</dd></div>
  );
  return (
    <KhungUngDung duong="/dashboard/ung-dung/tinh-gia" tieuDe="Tính giá bán" icon="ri-calculator-line"
      mo="Giá niêm yết đã gánh phí sàn, thuế, voucher, quảng cáo, affiliate và hàng hoàn — kèm giá hoà vốn và so sánh các sàn. Tính trên máy, không tốn token.">
      <div className="grid lg:grid-cols-2 gap-4">
        <div className={`${the} p-4 grid sm:grid-cols-2 gap-3 self-start`}>
          <label className="block text-sm text-gray-700 dark:text-gray-200 sm:col-span-2">Lấy từ Kho hàng ({sp.length} sản phẩm)
            <select value={spId} onChange={(e) => chonSp(e.target.value)} className={`${lop} mt-1`}>
              <option value="">— Tự nhập —</option>
              {sp.map((p) => <option key={p.id} value={p.id}>{p.ten} · vốn {vnd(p.giaVon)} · đang bán {vnd(p.giaBan)}</option>)}
            </select>
          </label>
          {nhom('Chi phí mỗi đơn')}
          {so('von', 'Giá vốn / sản phẩm')}{so('dongGoi', 'Đóng gói, tem nhãn')}{so('ship', 'Shop chịu phí ship')}
          <label className="block text-sm text-gray-700 dark:text-gray-200">Bán ở đâu
            <select value={v.san} onChange={(e) => { const s = SAN[e.target.value]; setV({ ...v, san: e.target.value, phi: s.phi, tt: s.tt, coDinh: s.coDinh }); }} className={`${lop} mt-1`}>
              {Object.entries(SAN).map(([k, s]) => <option key={k} value={k}>{s.ten}</option>)}
            </select>
          </label>
          {nhom('Phí sàn & thuế')}
          {so('phi', 'Phí sàn (cố định + dịch vụ) %', 0.5)}{so('tt', 'Phí thanh toán %', 0.5)}
          {so('coDinh', 'Phí cố định mỗi đơn (đ)', 500, 'Phí hạ tầng/xử lý đơn sàn thu theo đơn')}{so('thue', 'Thuế %', 0.5, 'Hộ kinh doanh thường 1% GTGT + 0,5% TNCN')}
          {nhom('Marketing')}
          {so('voucher', 'Voucher shop tài trợ %', 1)}{so('qc', 'Quảng cáo % doanh thu', 1, 'Chi ads / doanh thu (= 100 / ROAS)')}
          {so('aff', 'Hoa hồng affiliate / KOC %', 1)}
          {nhom('Hàng hoàn, huỷ')}
          {so('hoan', 'Tỉ lệ đơn hoàn %', 1)}{so('phiHoan', 'Mất mỗi đơn hoàn (ship 2 chiều)', 1000)}
          {nhom('Mục tiêu')}
          <label className="block text-sm text-gray-700 dark:text-gray-200">Lãi mong muốn
            <span className="flex gap-2 mt-1">
              <input type="number" min={0} value={v.lai} onChange={(e) => d('lai', e.target.value)} className={`${lop} tabular-nums`} />
              <select value={v.kieuLai} onChange={(e) => d('kieuLai', e.target.value)} className={`${lop} !w-28`}>
                <option value="pt">% giá</option><option value="tien">đồng</option>
              </select>
            </span>
          </label>
          {so('dangBan', 'Giá đang bán (để kiểm lãi)')}
          <p className="sm:col-span-2 text-xs text-gray-500 dark:text-gray-400">Phí sàn đặt sẵn là mức ước tính — kiểm biểu phí mới nhất của sàn theo ngành hàng của bạn.</p>
        </div>
        <div className="space-y-4 self-start">
          <div className={`${the} p-5`} aria-live="polite">
            {r.hong ? (
              <p className="text-sm text-red-700 dark:text-red-300">Phí + lãi đã từ 100% giá bán trở lên — không có giá nào đạt được. Giảm lãi, quảng cáo hoặc phí.</p>
            ) : (<>
              <div className="text-sm text-gray-500 dark:text-gray-400">Giá niêm yết đề xuất</div>
              <div className="text-4xl font-semibold text-[#2f9e44] tabular-nums mt-1">{vnd(gNiem)}</div>
              <div className="text-xs text-gray-500 mt-1">tính đúng: {vnd(r.g)} — làm tròn kiểu …900</div>
              <dl className="mt-5 space-y-2 text-sm tabular-nums">
                {dong('Giá vốn + đóng gói + ship', v.von + v.dongGoi + v.ship)}
                {dong('Phí sàn + phí cố định', gNiem * v.phi / 100 + v.coDinh)}
                {dong('Phí thanh toán', gNiem * v.tt / 100)}
                {dong('Thuế', gNiem * v.thue / 100)}
                {dong('Voucher + quảng cáo + affiliate', gNiem * (v.voucher + v.qc + v.aff) / 100)}
                {dong('Lỗ hàng hoàn (chia đều)', r.hoanMoiDon)}
                <div className="flex justify-between border-t border-gray-200 dark:border-gray-700 pt-2 font-semibold text-gray-900 dark:text-gray-100">
                  <dt>Lãi thực mỗi đơn</dt><dd className={laiThat < 0 ? 'text-red-600' : ''}>{vnd(laiThat)} ({gNiem ? (laiThat / gNiem * 100).toFixed(1) : 0}%)</dd>
                </div>
              </dl>
              <div className="mt-4 grid grid-cols-2 gap-2 text-xs text-gray-600 dark:text-gray-300 tabular-nums">
                <div>Giá hoà vốn (sàn flash sale): <b>{vnd(r.hoaVon)}</b></div>
                <div>Giá gạch (hiện giảm 30%): <b>{vnd(tron(gNiem / 0.7))}</b></div>
              </div>
              {spId && <div className="mt-4 flex items-center gap-3">
                <button type="button" onClick={luuGia} className="px-3 py-1.5 rounded-lg text-sm font-medium bg-[#2f9e44] text-white">Lưu giá này vào sản phẩm</button>
                {bao && <span className="text-xs text-green-700 dark:text-green-400">{bao}</span>}
              </div>}
            </>)}
          </div>
          {v.dangBan > 0 && (() => { const l = r.laiO(v.dangBan); return (
            <div className={`${the} p-4 text-sm tabular-nums`}>
              Đang bán <b>{vnd(v.dangBan)}</b> → lãi thật <b className={l < 0 ? 'text-red-600' : 'text-[#2f9e44]'}>{vnd(l)}</b> mỗi đơn ({(l / v.dangBan * 100).toFixed(1)}%)
              {l < 0 && <span className="block text-red-600 mt-1">Đang lỗ — mỗi đơn bán ra mất {vnd(-l)}.</span>}
            </div>); })()}
          <div className={`${the} p-4 overflow-x-auto`}>
            <div className="text-sm font-medium text-gray-700 dark:text-gray-200 mb-2">So sánh các nơi bán (cùng vốn, marketing, lãi)</div>
            <table className="w-full text-sm tabular-nums">
              <thead><tr className="text-xs text-gray-500 text-left"><th className="py-1">Nơi bán</th><th className="text-right">Giá đề xuất</th><th className="text-right">Hoà vốn</th>{v.dangBan > 0 && <th className="text-right">Lãi ở giá đang bán</th>}</tr></thead>
              <tbody>{Object.entries(SAN).map(([k, s]) => { const x = tinh({ ...v, san: k, phi: s.phi, tt: s.tt, coDinh: s.coDinh }); const l = x.laiO(v.dangBan); return (
                <tr key={k} className={`border-t border-gray-100 dark:border-gray-800 ${k === v.san ? 'font-semibold' : ''}`}>
                  <td className="py-1.5">{s.ten}</td><td className="text-right">{x.hong ? '—' : vnd(x.gNiem)}</td><td className="text-right">{vnd(x.hoaVon)}</td>
                  {v.dangBan > 0 && <td className={`text-right ${l < 0 ? 'text-red-600' : ''}`}>{vnd(l)}</td>}
                </tr>); })}</tbody>
            </table>
          </div>
        </div>
      </div>
    </KhungUngDung>
  );
}
