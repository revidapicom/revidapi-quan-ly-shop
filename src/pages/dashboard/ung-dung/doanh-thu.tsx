import { useEffect, useMemo, useState } from 'react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid, BarChart, Bar } from 'recharts';
import KhungUngDung from './KhungUngDung';
import ChuMarkdown from '../components/ChuMarkdown';
import { listChatModels, type ChatModel } from '../../../lib/chat-api';
import { hoiAI } from '../../../lib/ung-dung';
import { csvMau } from '../../../lib/du-lieu-mau';
import { laExcel, docExcel } from '../../../lib/excel';

/**
 * Ước tính doanh thu – lãi từ tệp CSV đơn hàng (Shopee, TikTok Shop, Woo, Excel tự làm).
 * Ý tưởng bảng phí/thuế + biểu đồ học từ PolyMetrics (MIT, © Cù Kim Ngọc); mã viết lại.
 * Tệp đọc trên trình duyệt, KHÔNG gửi lên máy chủ. AI chỉ nhận số đã tổng hợp.
 */
type Dong = Record<string, string>;
type Cot = { ngay: string; sp: string; sl: string; tien: string; von: string; tt: string; ma: string };
const MAU: Record<string, { phi: number; ten: string }> = {
  'tu-ban': { phi: 0, ten: 'Tự bán / website' },
  shopee: { phi: 0.14, ten: 'Shopee (~14%)' },
  tiktok: { phi: 0.12, ten: 'TikTok Shop (~12%)' },
  lazada: { phi: 0.13, ten: 'Lazada (~13%)' },
};
const o = 'px-2 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm text-gray-800 dark:text-gray-100';
const the = 'rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900';
const vnd = (n: number) => Math.round(n).toLocaleString('vi-VN') + ' đ';
const gon = (n: number) => n >= 1e9 ? (n / 1e9).toFixed(1) + ' tỷ' : n >= 1e6 ? (n / 1e6).toFixed(1) + ' tr' : n >= 1e3 ? Math.round(n / 1e3) + 'k' : String(Math.round(n));

/** CSV có ngoặc kép, dấu phẩy hoặc chấm phẩy (Excel tiếng Việt hay xuất ;). */
function docCsv(chu: string): Dong[] {
  chu = chu.replace(/^\uFEFF/, '');
  const dau = chu.split(/\r?\n/, 1)[0] || '';
  const tach = (dau.split(';').length > dau.split(',').length) ? ';' : (dau.includes('\t') ? '\t' : ',');
  const hang: string[][] = [];
  let cur: string[] = [], o2 = '', trong = false;
  for (let i = 0; i < chu.length; i++) {
    const c = chu[i];
    if (trong) {
      if (c === '"') { if (chu[i + 1] === '"') { o2 += '"'; i++; } else trong = false; } else o2 += c;
    } else if (c === '"') trong = true;
    else if (c === tach) { cur.push(o2); o2 = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && chu[i + 1] === '\n') i++; cur.push(o2); o2 = ''; if (cur.some((x) => x.trim())) hang.push(cur); cur = []; }
    else o2 += c;
  }
  cur.push(o2); if (cur.some((x) => x.trim())) hang.push(cur);
  const [tieuDe, ...du] = hang;
  if (!tieuDe) return [];
  return du.map((r) => Object.fromEntries(tieuDe.map((k, i) => [k.trim(), (r[i] ?? '').trim()])));
}

/** "1.250.000 ₫", "1,250,000", "1250000.5" → số. */
function so(s: string): number {
  if (!s) return 0;
  let t = s.replace(/[^\d.,-]/g, '');
  if (/^-?\d{1,3}([.,]\d{3})+$/.test(t)) t = t.replace(/[.,]/g, '');
  else t = t.replace(/,(\d{1,2})$/, '.$1').replace(/,/g, '');
  const n = parseFloat(t);
  return Number.isFinite(n) ? n : 0;
}

/** Ngày dạng dd/mm/yyyy, yyyy-mm-dd, có giờ phía sau → yyyy-mm-dd. */
function ngay(s: string): string {
  const a = /(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (a) return `${a[1]}-${a[2].padStart(2, '0')}-${a[3].padStart(2, '0')}`;
  const b = /(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/.exec(s);
  if (b) return `${b[3]}-${b[2].padStart(2, '0')}-${b[1].padStart(2, '0')}`;
  // Lazada: "05 Oct 2026 10:00"
  const c = /(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{4})/i.exec(s);
  if (c) return `${c[3]}-${String('janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(c[2].toLowerCase()) / 3 + 1).padStart(2, '0')}-${c[1].padStart(2, '0')}`;
  return '';
}

/** Đoán cột. Thử theo thứ tự ưu tiên: tên cột đúng của file xuất Shopee / TikTok Shop / Lazada trước, tên chung sau. */
function doanCot(ks: string[]): Cot {
  const tim = (...re: RegExp[]) => { for (const x of re) { const k = ks.find((k) => x.test(k.toLowerCase().trim())); if (k) return k; } return ''; };
  return {
    ngay: tim(/^ngày đặt hàng$/, /^created time$/, /^createtime$/, /ngày|ngay|date|thời gian|created|time/),
    sp: tim(/^tên sản phẩm$/, /^product name$/, /^itemname$/, /sản phẩm|san pham|tên hàng|product|item|mặt hàng/, /sku/),
    sl: tim(/^số lượng$/, /^quantity$/, /số lượng|so luong|qty|quantity|sl\b/),
    // Shopee: "Tổng giá bán (sản phẩm)" là tiền theo từng dòng hàng; cột "Tổng số tiền người mua thanh toán" lặp lại cả đơn trên mỗi dòng → đếm trùng.
    tien: tim(/^tổng giá bán \(sản phẩm\)$/, /^sku subtotal after discount$/, /^paidprice$/, /doanh thu|thành tiền|thanh tien|tổng tiền|tong tien|revenue|amount/, /total|giá bán|price/),
    von: tim(/giá vốn|gia von|cost|vốn/),
    tt: tim(/^trạng thái đơn hàng$/, /^order status$/, /^status$/, /trạng thái|trang thai|status/),
    ma: tim(/^mã đơn hàng$/, /^order id$/, /^ordernumber$/, /mã đơn|ma don|order ?(id|number|no)/),
  };
}

/** Đơn huỷ / hoàn / giao thất bại không tính doanh thu. */
const BO = /hủy|huỷ|cancel|trả hàng|hoàn tiền|hoàn hàng|return|refund|fail|thất bại|unpaid|chưa thanh toán/i;

export default function DoanhThu() {
  const hep = typeof window !== 'undefined' && window.innerWidth < 640;
  const [dong, setDong] = useState<Dong[]>([]);
  const [tenTep, setTenTep] = useState('');
  const [cot, setCot] = useState<Cot>({ ngay: '', sp: '', sl: '', tien: '', von: '', tt: '', ma: '' });
  const [san, setSan] = useState(() => { try { return localStorage.getItem('doanh-thu-san') || 'shopee'; } catch { return 'shopee'; } });
  const [phi, setPhi] = useState(() => MAU[san]?.phi ?? 0);
  const [thue, setThue] = useState(0.015);
  const [vonPt, setVonPt] = useState(0.5);
  const [loi, setLoi] = useState('');
  const [models, setModels] = useState<ChatModel[]>([]);
  const [model, setModel] = useState('');
  const [ai, setAi] = useState('');
  const [dang, setDang] = useState(false);

  useEffect(() => {
    void listChatModels().then((c) => {
      const ds = c.data.filter((m) => !m.free && !/review|embed|tts|image/i.test(m.id));
      setModels(ds); setModel(ds.find((m) => m.id === 'deepseek-v4-pro')?.id || ds[0]?.id || '');
    }).catch(() => {});
  }, []);

  async function moTep(f: File | undefined) {
    if (!f) return;
    setLoi(''); setAi('');
    if (f.size > 30 * 1024 * 1024) { setLoi('Tệp lớn hơn 30 MB — hãy lọc bớt cột/tháng rồi thử lại.'); return; }
    let ds: Dong[];
    if (laExcel(f.name)) {
      // File xuất từ sàn thường 1 sheet; nhiều sheet thì lấy sheet đông dòng nhất.
      try { const bang = await docExcel(f); ds = docCsv(bang.sort((a, b) => b.soDong - a.soDong)[0].csv); }
      catch (e) { setLoi(e instanceof Error ? e.message : 'Không đọc được tệp Excel.'); return; }
    } else if (/\.(csv|tsv|txt)$/i.test(f.name)) ds = docCsv(await f.text());
    else { setLoi('Cần tệp .xlsx hoặc .csv — đúng tệp tải về từ mục Xuất đơn hàng của sàn.'); return; }
    if (!ds.length) { setLoi('Không đọc được dòng nào trong tệp.'); return; }
    setDong(ds); setTenTep(f.name); setCot(doanCot(Object.keys(ds[0])));
  }

  const kq = useMemo(() => {
    if (!dong.length || !cot.tien) return null;
    const theoNgay = new Map<string, number>(), theoSp = new Map<string, { tien: number; sl: number }>();
    let tien = 0, von = 0, sl = 0, coVon = false, boQua = 0;
    const maDon = new Set<string>();
    let dongTinh = 0;
    for (const d of dong) {
      if (cot.tt && BO.test(d[cot.tt] || '')) { boQua++; continue; }
      const t = so(d[cot.tien]); if (!t) continue;
      dongTinh++; if (cot.ma && d[cot.ma]) maDon.add(d[cot.ma]);
      const q = cot.sl ? so(d[cot.sl]) || 1 : 1;
      tien += t; sl += q;
      if (cot.von && d[cot.von]) { von += so(d[cot.von]); coVon = true; }
      const n = cot.ngay ? ngay(d[cot.ngay]) : '';
      if (n) theoNgay.set(n, (theoNgay.get(n) || 0) + t);
      const s = cot.sp ? (d[cot.sp] || '(không tên)').slice(0, 60) : '';
      if (s) { const c = theoSp.get(s) || { tien: 0, sl: 0 }; c.tien += t; c.sl += q; theoSp.set(s, c); }
    }
    if (!coVon) von = tien * vonPt;
    const phiSan = tien * phi, tienThue = tien * thue, lai = tien - phiSan - tienThue - von;
    return {
      tien, von, sl, phiSan, tienThue, lai, coVon, boQua, don: maDon.size || dongTinh,
      ngay: [...theoNgay].sort(([a], [b]) => a.localeCompare(b)).map(([n, v]) => ({ n: n.slice(5).split('-').reverse().join('/'), v })),
      sp: [...theoSp].sort((a, b) => b[1].tien - a[1].tien).slice(0, 10).map(([ten, v]) => ({ ten, ...v })),
    };
  }, [dong, cot, phi, thue, vonPt]);

  async function nhanXet() {
    if (!kq || !model || dang) return;
    setDang(true); setAi(''); setLoi('');
    // Chỉ gửi số tổng hợp — không gửi dòng đơn hàng (có thể có tên, SĐT khách).
    const tom = `Tổng doanh thu ${vnd(kq.tien)}, ${kq.don} đơn, ${kq.sl} sản phẩm.\nPhí sàn ${(phi * 100).toFixed(1)}% = ${vnd(kq.phiSan)}; thuế ${(thue * 100).toFixed(1)}% = ${vnd(kq.tienThue)}; vốn ${kq.coVon ? 'theo tệp' : 'ước ' + Math.round(vonPt * 100) + '%'} = ${vnd(kq.von)}; lãi ước ${vnd(kq.lai)} (${kq.tien ? (kq.lai / kq.tien * 100).toFixed(1) : 0}%).\n`
      + `Doanh thu theo ngày:\n${kq.ngay.slice(-60).map((x) => `${x.n}: ${gon(x.v)}`).join(', ')}\nTop sản phẩm:\n${kq.sp.map((x) => `- ${x.ten}: ${vnd(x.tien)}, ${x.sl} sp`).join('\n')}`;
    try {
      await hoiAI(model, [
        { role: 'system', content: 'Bạn là chuyên gia tài chính cho người bán hàng online Việt Nam. Nhận xét số liệu: xu hướng, ngày/sản phẩm nổi bật, biên lãi có ổn không, 3-5 việc cụ thể để tăng lãi. Chỉ dùng số được đưa, không bịa. Tiếng Việt, có tiêu đề ngắn.' },
        { role: 'user', content: tom },
      ], undefined, setAi);
    } catch (e) { setLoi(e instanceof Error ? e.message : 'Lỗi'); }
    finally { setDang(false); }
  }

  const ks = dong[0] ? Object.keys(dong[0]) : [];
  const chonCot = (k: keyof Cot, nhan: string, batBuoc = false) => (
    <label className="text-xs text-gray-500 dark:text-gray-400">{nhan}{batBuoc && ' *'}
      <select value={cot[k]} onChange={(e) => setCot({ ...cot, [k]: e.target.value })} className={`${o} mt-1 block w-full`}>
        <option value="">— không có —</option>{ks.map((x) => <option key={x} value={x}>{x}</option>)}
      </select>
    </label>
  );

  return (
    <KhungUngDung duong="/dashboard/ung-dung/doanh-thu" tieuDe="Ước tính doanh thu & lãi" icon="ri-line-chart-line"
      mo="Thả tệp đơn hàng xuất từ Shopee, TikTok Shop, Lazada (.xlsx) hoặc CSV tự làm: tính phí sàn, thuế, lãi; biểu đồ theo ngày và top sản phẩm. Tệp xử lý ngay trên máy bạn, không tải lên. AI nhận xét chỉ tốn token khi bấm.">
      <label className={`${the} block p-6 text-center cursor-pointer border-dashed hover:border-[#2f9e44]`}
        onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void moTep(e.dataTransfer.files[0]); }}>
        <i className="ri-file-upload-line text-3xl text-[#2f9e44]" />
        <div className="text-sm text-gray-700 dark:text-gray-200 mt-1">{tenTep ? `${tenTep} · ${dong.length.toLocaleString('vi-VN')} dòng — bấm để đổi tệp` : 'Kéo thả hoặc bấm để chọn tệp đơn hàng (.xlsx hoặc .csv)'}</div>
        <input type="file" accept=".xlsx,.xlsm,.xls,.csv,.tsv,.txt,text/csv" className="hidden" onChange={(e) => { void moTep(e.target.files?.[0]); e.target.value = ''; }} />
      </label>
      {!tenTep && (
        <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">Chưa có tệp?{' '}
          <button type="button" className="text-[#2f9e44] hover:underline" onClick={() => void moTep(new File([csvMau()], 'don-hang-mau.csv', { type: 'text/csv' }))}>Thử với 30 ngày đơn hàng mẫu</button></p>
      )}
      <HuongDan />
      {loi && <p className="mt-3 text-sm text-red-700 dark:text-red-300" role="alert">{loi}</p>}

      {dong.length > 0 && (
        <div className={`${the} p-4 mt-4 grid grid-cols-2 md:grid-cols-5 gap-3`}>
          {chonCot('tien', 'Cột tiền (doanh thu)', true)}{chonCot('ngay', 'Cột ngày')}{chonCot('sp', 'Cột sản phẩm')}{chonCot('sl', 'Cột số lượng')}{chonCot('von', 'Cột giá vốn')}{chonCot('tt', 'Cột trạng thái')}{chonCot('ma', 'Cột mã đơn')}
          <label className="text-xs text-gray-500 dark:text-gray-400">Bán ở đâu
            <select value={san} onChange={(e) => { setSan(e.target.value); setPhi(MAU[e.target.value].phi); try { localStorage.setItem('doanh-thu-san', e.target.value); } catch { /* bỏ qua */ } }} className={`${o} mt-1 block w-full`}>
              {Object.entries(MAU).map(([k, v]) => <option key={k} value={k}>{v.ten}</option>)}
            </select>
          </label>
          <label className="text-xs text-gray-500 dark:text-gray-400">Phí sàn %
            <input type="number" min={0} max={60} step={0.5} value={+(phi * 100).toFixed(2)} onChange={(e) => setPhi(Math.max(0, +e.target.value) / 100)} className={`${o} mt-1 block w-full`} />
          </label>
          <label className="text-xs text-gray-500 dark:text-gray-400">Thuế %
            <input type="number" min={0} max={30} step={0.5} value={+(thue * 100).toFixed(2)} onChange={(e) => setThue(Math.max(0, +e.target.value) / 100)} className={`${o} mt-1 block w-full`} />
          </label>
          {!cot.von && (
            <label className="text-xs text-gray-500 dark:text-gray-400">Vốn ước % giá bán
              <input type="number" min={0} max={100} step={1} value={Math.round(vonPt * 100)} onChange={(e) => setVonPt(Math.max(0, +e.target.value) / 100)} className={`${o} mt-1 block w-full`} />
            </label>
          )}
        </div>
      )}
      {dong.length > 0 && !cot.tien && <p className="mt-3 text-sm text-amber-700 dark:text-amber-300">Chọn cột tiền để tính.</p>}

      {kq && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mt-4">
            {[['Doanh thu', kq.tien, ''], ['Phí sàn', kq.phiSan, ''], ['Thuế', kq.tienThue, ''], [kq.coVon ? 'Giá vốn' : 'Vốn (ước)', kq.von, ''],
              ['Lãi ước tính', kq.lai, kq.tien ? `${(kq.lai / kq.tien * 100).toFixed(1)}%` : '']].map(([k, v, phu]) => (
              <div key={String(k)} className={`${the} p-3`}>
                <div className="text-xs text-gray-500 dark:text-gray-400">{k}</div>
                <div className={`text-lg font-semibold tabular-nums ${k === 'Lãi ước tính' && Number(v) < 0 ? 'text-red-600 dark:text-red-400' : 'text-gray-900 dark:text-gray-100'}`}>{vnd(Number(v))}</div>
                {phu && <div className="text-xs text-gray-500 dark:text-gray-400 tabular-nums">biên {phu}</div>}
              </div>
            ))}
          </div>

          <p className="mt-2 text-xs text-gray-500 dark:text-gray-400 tabular-nums">
            Tính trên {kq.don.toLocaleString('vi-VN')} đơn · {kq.sl.toLocaleString('vi-VN')} sản phẩm{kq.boQua > 0 && <> · bỏ qua {kq.boQua.toLocaleString('vi-VN')} dòng đã huỷ/hoàn/chưa thanh toán</>}.
            Phí sàn là mức ước — mở mục Ví/Doanh thu trên sàn để biết phí thật rồi sửa ô "Phí sàn %".
          </p>
          <div className="grid lg:grid-cols-2 gap-4 mt-4">
            {kq.ngay.length > 1 && (
              <div className={`${the} p-4`}>
                <div className="text-sm font-medium text-gray-800 dark:text-gray-100 mb-2">Doanh thu theo ngày</div>
                <div className="h-64">
                  <ResponsiveContainer>
                    <AreaChart data={kq.ngay} margin={{ left: 0, right: 8, top: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-gray-200 dark:text-gray-700" />
                      <XAxis dataKey="n" tick={{ fontSize: 11 }} stroke="#9ca3af" minTickGap={16} />
                      <YAxis tickFormatter={gon} tick={{ fontSize: 11 }} stroke="#9ca3af" width={48} />
                      <Tooltip formatter={(v) => vnd(Number(v))} labelFormatter={(l) => `Ngày ${l}`} />
                      <Area type="monotone" dataKey="v" name="Doanh thu" stroke="#2f9e44" fill="#2f9e44" fillOpacity={0.15} strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
            {kq.sp.length > 0 && (
              <div className={`${the} p-4`}>
                <div className="text-sm font-medium text-gray-800 dark:text-gray-100 mb-2">Top 10 sản phẩm</div>
                <div className="h-64">
                  <ResponsiveContainer>
                    <BarChart data={kq.sp} layout="vertical" margin={{ left: 8, right: 8 }}>
                      <XAxis type="number" tickFormatter={gon} tick={{ fontSize: 11 }} stroke="#9ca3af" />
                      <YAxis type="category" dataKey="ten" width={hep ? 96 : 150} stroke="#9ca3af" tick={(p: { x: number; y: number; payload: { value: string } }) => { const s = p.payload.value; const n = hep ? 13 : 22; return <text x={p.x} y={p.y} dy={4} textAnchor="end" fontSize={11} fill="#9ca3af"><title>{s}</title>{s.length > n ? s.slice(0, n - 1) + '…' : s}</text>; }} />
                      <Tooltip formatter={(v) => vnd(Number(v))} />
                      <Bar dataKey="tien" name="Doanh thu" fill="#2f9e44" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </div>

          <div className={`${the} p-4 mt-4`}>
            <div className="flex flex-wrap items-end gap-2">
              <label className="text-xs text-gray-500 dark:text-gray-400">Model AI
                <select value={model} onChange={(e) => setModel(e.target.value)} className={`${o} mt-1 block`}>
                  {models.map((m) => <option key={m.id} value={m.id}>{m.label || m.id}</option>)}
                </select>
              </label>
              <button type="button" onClick={() => void nhanXet()} disabled={dang || !model}
                className="px-4 py-2 rounded-lg bg-[#2f9e44] text-white text-sm font-medium disabled:opacity-40">
                <i className="ri-sparkling-line mr-1" />{dang ? 'AI đang đọc số…' : 'AI nhận xét số liệu'}
              </button>
              <span className="text-xs text-gray-500 dark:text-gray-400">Chỉ gửi số tổng hợp, không gửi thông tin khách trong đơn.</span>
            </div>
            {ai && <div className="mt-3 text-[15px] text-gray-800 dark:text-gray-100"><ChuMarkdown chu={ai} /></div>}
          </div>
        </>
      )}
    </KhungUngDung>
  );
}

/** Hướng dẫn lấy tệp đơn hàng từng sàn. Đường menu các sàn hay đổi tên — mô tả theo mục chính, không theo nút cụ thể. */
const BUOC: { san: string; buoc: string[] }[] = [
  { san: 'Shopee', buoc: [
    'Vào Kênh Người Bán (banhang.shopee.vn) → Quản lý đơn hàng → Tất cả.',
    'Chọn khoảng ngày (tối đa 1 tháng mỗi lần) → bấm Xuất.',
    'Đợi tệp tạo xong → Tải về. Được tệp .xlsx tên dạng Order.all.….xlsx.',
    'Thả nguyên tệp vào đây, không cần mở hay sửa.',
  ] },
  { san: 'TikTok Shop', buoc: [
    'Vào Seller Center (seller-vn.tiktok.com) → Đơn hàng → Quản lý đơn hàng.',
    'Lọc khoảng ngày → Xuất đơn hàng → chọn Excel hoặc CSV.',
    'Mở mục Lịch sử xuất / Tải xuống → tải tệp về.',
    'Thả tệp vào đây. Dòng mô tả thứ hai của TikTok được tự bỏ qua.',
  ] },
  { san: 'Lazada', buoc: [
    'Vào Seller Center (sellercenter.lazada.vn) → Đơn hàng → Quản lý đơn hàng.',
    'Chọn khoảng ngày → Xuất → Xuất tất cả.',
    'Tải tệp ở mục Hoạt động xuất / Lịch sử xuất.',
    'Thả tệp vào đây. Lazada mỗi dòng là 1 sản phẩm nên không cần cột số lượng.',
  ] },
  { san: 'Website / Excel tự làm', buoc: [
    'Cần ít nhất cột tiền mỗi đơn. Nên có thêm: Ngày, Tên sản phẩm, Số lượng, Giá vốn, Trạng thái.',
    'Lưu .xlsx hoặc CSV UTF-8 (Excel: Tệp → Lưu thành → CSV UTF-8).',
    'WooCommerce: Đơn hàng → Xuất CSV (plugin xuất đơn) rồi thả vào đây.',
  ] },
];

function HuongDan() {
  return (
    <details className="mt-3 rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 p-4 text-sm text-gray-700 dark:text-gray-200">
      <summary className="cursor-pointer font-medium text-[#2f9e44]">Cách lấy tệp đơn hàng từ Shopee, TikTok Shop, Lazada</summary>
      <div className="grid md:grid-cols-2 gap-4 mt-3">
        {BUOC.map((x) => (
          <div key={x.san}>
            <div className="font-medium text-gray-900 dark:text-gray-100">{x.san}</div>
            <ol className="list-decimal pl-5 mt-1 space-y-1 text-gray-600 dark:text-gray-300">{x.buoc.map((b) => <li key={b}>{b}</li>)}</ol>
          </div>
        ))}
      </div>
      <ul className="list-disc pl-5 mt-4 space-y-1 text-gray-600 dark:text-gray-300">
        <li>Đơn có trạng thái <b>đã huỷ, trả hàng/hoàn tiền, giao thất bại, chưa thanh toán</b> được tự bỏ khỏi doanh thu.</li>
        <li>Tệp sàn không có giá vốn: điền ô <b>“Vốn ước % giá bán”</b>, hoặc thêm cột “Giá vốn” vào tệp để tính đúng từng đơn.</li>
        <li>Tệp chỉ đọc trên máy bạn, không tải lên máy chủ. Bấm “AI nhận xét” thì chỉ gửi số tổng hợp, không gửi tên/SĐT người mua.</li>
        <li>Sàn hiện không cho ứng dụng ngoài đăng nhập thay bạn — vì vậy mới cần tải tệp. Không bao giờ nhập mật khẩu sàn vào đây.</li>
      </ul>
    </details>
  );
}
