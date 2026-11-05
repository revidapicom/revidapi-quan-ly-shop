/**
 * Nhập đơn từ file xuất của Shopee / TikTok Shop / bảng tự làm (bán ngoài).
 * Mỗi dòng một món, các dòng cùng mã đơn gộp thành một đơn. Đơn vào trạng thái "chờ duyệt",
 * duyệt mới trừ kho — giống đơn từ chat. Nhập lại cùng file không tạo đơn trùng (id theo mã đơn gốc).
 */
import { docHet, ghi, homNay, type DonHang, type SanPham } from './erp-db';
import type { SheetCsv } from './excel';

/** Trạng thái đơn coi là huỷ. 25/10/2026: từng có "hoan" trơn nên khớp cả "Hoàn thành" — 6.985 đơn nhập vào thành huỷ, doanh thu 0đ. */
const HUY = /huy|cancel|tra hang|hoan tien|hoan hang|refund|that bai|failed/;

/** Sửa một lần các đơn đã nhập nhầm thành huỷ (trạng thái gốc nằm ở đoạn thứ hai của ghi chú). Trả số đơn đã sửa. */
export async function suaDonNhapNham(): Promise<number> {
  let n = 0;
  for (const d of await docHet<DonHang>('donHang')) {
    if (!d.id.startsWith('xl-') || d.trangThai !== 'huy') continue;
    const tt = bo(d.ghiChu.split(' — ')[1] || '');
    if (!tt || HUY.test(tt)) continue;
    await ghi('donHang', { ...d, trangThai: 'cho' }); n++;
  }
  return n;
}

const bo = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9#]+/g, ' ').trim();

export function tachCsv(csv: string): string[][] {
  const ra: string[][] = []; let h: string[] = []; let o = ''; let q = false;
  for (let i = 0; i < csv.length; i++) {
    const c = csv[i];
    if (q) { if (c === '"' && csv[i + 1] === '"') { o += '"'; i++; } else if (c === '"') q = false; else o += c; }
    else if (c === '"') q = true;
    else if (c === ',') { h.push(o); o = ''; }
    else if (c === '\n') { h.push(o); ra.push(h); h = []; o = ''; }
    else if (c !== '\r') o += c;
  }
  h.push(o); ra.push(h);
  return ra;
}

// Tên cột (đã bỏ dấu, chữ thường) theo thứ tự ưu tiên. Khớp "bằng" trước, rồi "chứa".
const COT = {
  ma: ['ma don hang', 'order id', 'ma don', 'so don', 'order number', 'ma'],
  ngay: ['ngay dat hang', 'created time', 'ngay tao don', 'ngay', 'order date', 'date'],
  tt: ['trang thai don hang', 'order status', 'trang thai', 'status'],
  ten: ['ten nguoi nhan', 'recipient', 'ten khach hang', 'khach hang', 'ten khach', 'nguoi mua', 'buyer username', 'customer'],
  sdt: ['so dien thoai', 'phone #', 'phone', 'sdt', 'dien thoai'],
  dc: ['dia chi nhan hang', 'detail address', 'dia chi', 'address'],
  sp: ['ten san pham', 'product name', 'san pham', 'mat hang', 'ten hang', 'product'],
  sku: ['sku phan loai hang', 'seller sku', 'sku san pham', 'sku', 'ma hang', 'ma sp'],
  sl: ['so luong', 'quantity', 'sl', 'qty'],
  gia: ['gia uu dai', 'sku unit original price', 'don gia', 'gia ban', 'gia', 'price'],
  ship: ['phi van chuyen nguoi mua tra', 'shipping fee after discount', 'phi van chuyen du kien', 'phi ship', 'phi van chuyen', 'shipping fee'],
  giam: ['ma giam gia cua shop', 'seller discount', 'giam gia', 'chiet khau', 'discount'],
} as const;
type Cot = keyof typeof COT;

function timCot(dau: string[]) {
  const b = dau.map(bo); const ra: Partial<Record<Cot, number>> = {};
  for (const k of Object.keys(COT) as Cot[]) {
    for (const t of COT[k]) {
      let i = b.indexOf(t);
      if (i < 0 && t.length > 3) i = b.findIndex((x) => x.includes(t));
      if (i >= 0 && !Object.values(ra).includes(i)) { ra[k] = i; break; }
    }
  }
  return ra;
}

const soTien = (s = '') => { const t = s.replace(/[^\d,.-]/g, ''); if (!t) return 0; const n = Number(/[.,]\d{3}(\D|$)/.test(t) ? t.replace(/[.,]/g, '') : t.replace(',', '.')); return Number.isFinite(n) ? Math.round(n) : 0; };
function ngayISO(s = '') {
  let m = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = s.match(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/); if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return homNay();
}

export type KetQuaNhap = { nguon: string; moi: number; trung: number; huy: number; boQua: number; khongKhop: number };

export async function nhapDonExcel(sheets: SheetCsv[]): Promise<KetQuaNhap> {
  const [sps, cu] = await Promise.all([docHet<SanPham>('sanPham'), docHet<DonHang>('donHang')]);
  const daCo = new Set(cu.map((d) => d.id));
  const theoMa = new Map(sps.filter((p) => p.ma).map((p) => [bo(p.ma), p]));
  const theoTen = new Map(sps.map((p) => [bo(p.ten), p]));
  const kq: KetQuaNhap = { nguon: '', moi: 0, trung: 0, huy: 0, boQua: 0, khongKhop: 0 };
  for (const sh of sheets) {
    const hang = tachCsv(sh.csv);
    const iDau = hang.slice(0, 10).findIndex((h) => { const c = timCot(h); return c.sp != null && (c.sl != null || c.ma != null); });
    if (iDau < 0) continue;
    const c = timCot(hang[iDau]);
    const dauB = hang[iDau].map(bo).join('|');
    const nguon = /order id/.test(dauB) && /seller sku|recipient/.test(dauB) ? 'TikTok' : /ma don hang/.test(dauB) && /nguoi nhan|sku phan loai/.test(dauB) ? 'Shopee' : 'Bán ngoài';
    const tienTo = nguon === 'TikTok' ? 'TT' : nguon === 'Shopee' ? 'SP' : 'NG';
    kq.nguon = kq.nguon ? kq.nguon : nguon;
    const g = (h: string[], k: Cot) => (c[k] != null ? (h[c[k]!] ?? '').trim() : '');
    const don = new Map<string, DonHang>();
    let stt = 0;
    for (const h of hang.slice(iDau + 1)) {
      const tenSp = g(h, 'sp'); const sl = soTien(g(h, 'sl')) || (c.sl == null ? 1 : 0);
      if (!tenSp || sl <= 0) { kq.boQua++; continue; } // dòng mô tả cột (TikTok) / dòng tổng
      const ma = g(h, 'ma') || `${sh.ten}-${++stt}`;
      const id = `xl-${tienTo}-${ma}`;
      let d = don.get(id);
      if (!d) {
        const tt = bo(g(h, 'tt'));
        d = {
          id, so: `${tienTo}-${ma}`, ngay: ngayISO(g(h, 'ngay')), lienHeId: '', tenKhach: g(h, 'ten'), sdt: g(h, 'sdt').replace(/[^\d+]/g, ''),
          dong: [], giam: soTien(g(h, 'giam')), phiShip: soTien(g(h, 'ship')), thanhToan: nguon === 'Bán ngoài' ? 'tien-mat' : 'chuyen-khoan', daThu: 0,
          trangThai: HUY.test(tt) ? 'huy' : 'cho',
          ghiChu: [`${nguon} ${ma}`, g(h, 'tt'), g(h, 'dc')].filter(Boolean).join(' — '), tao: Date.now(),
        };
        don.set(id, d);
      }
      const p = theoMa.get(bo(g(h, 'sku'))) || theoTen.get(bo(tenSp));
      if (!p) kq.khongKhop++;
      const gia = soTien(g(h, 'gia')) || p?.giaBan || 0;
      d.dong.push({ spId: p?.id || '', ten: p?.ten || tenSp, sl, gia: c.gia != null && /tong|subtotal|thanh tien/.test(bo(hang[iDau][c.gia])) ? Math.round(gia / sl) : gia, giaVon: p?.giaVon || 0 });
    }
    for (const d of don.values()) {
      if (daCo.has(d.id)) { kq.trung++; continue; }
      if (d.trangThai !== 'cho') kq.huy++;
      d.daThu = 0;
      await ghi('donHang', d); daCo.add(d.id); kq.moi++;
    }
  }
  if (!kq.nguon) throw new Error('Không thấy cột sản phẩm / số lượng. File cần có dòng tiêu đề như "Mã đơn hàng, Tên sản phẩm, Số lượng, Giá".');
  return kq;
}
