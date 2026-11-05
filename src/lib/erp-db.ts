/**
 * ERP mini cho shop: kho hàng, đơn bán, thu chi — lưu trong IndexedDB của trình duyệt khách,
 * không gửi lên máy chủ. Khách hàng lấy từ CRM (crm-db) để không phải nhập hai lần.
 * Một đơn bán = trừ tồn + ghi thu trong cùng một giao dịch, huỷ đơn thì đảo lại cả hai.
 */
import { docHet as docCrm, xuatJson as xuatCrm, nhapJson as nhapCrm } from './crm-db';
import { xuatNhanSu, nhapNhanSu } from './nhan-su-db';
import { xuatVanHanh, nhapVanHanh } from './van-hanh-db';

export type SanPham = {
  id: string; ma: string; ten: string; dvt: string; nhom: string;
  giaVon: number; giaBan: number; ton: number; tonMin: number; tao: number; sua: number;
};
export type DongDon = { spId: string; ten: string; sl: number; gia: number; giaVon: number };
export type ThanhToan = 'tien-mat' | 'chuyen-khoan' | 'cong-no';
export type DonHang = {
  id: string; so: string; ngay: string; lienHeId: string; tenKhach: string; sdt: string;
  dong: DongDon[]; giam: number; phiShip: number; thanhToan: ThanhToan; daThu: number;
  trangThai: 'xong' | 'huy' | 'cho'; ghiChu: string; tao: number;
};
/** Một dòng sổ kho (kiểu Stock Ledger của ERPNext): biến động + tồn sau biến động để tra lịch sử từng mã. */
export type PhieuKho = { id: string; ngay: string; loai: LoaiPhieu; spId: string; sl: number; gia: number; tonSau?: number; ghiChu: string; tao: number };
export type LoaiPhieu = 'nhap' | 'ban' | 'huy-don' | 'kiem' | 'xuat-huy';
export const TEN_PHIEU: Record<LoaiPhieu, string> = { nhap: 'Nhập hàng', ban: 'Xuất bán', 'huy-don': 'Trả về (huỷ đơn)', kiem: 'Kiểm kho', 'xuat-huy': 'Xuất huỷ' };
export type ThuChi = { id: string; ngay: string; loai: 'thu' | 'chi'; soTien: number; hangMuc: string; ghiChu: string; donId?: string; tao: number };

export const TEN_TT: Record<ThanhToan, string> = { 'tien-mat': 'Tiền mặt', 'chuyen-khoan': 'Chuyển khoản', 'cong-no': 'Công nợ' };
export const HANG_MUC_THU = ['Bán hàng', 'Thu nợ khách', 'Thu khác'];
export const HANG_MUC_CHI = ['Nhập hàng', 'Phí ship', 'Quảng cáo', 'Mặt bằng', 'Lương', 'Điện nước', 'Chi khác'];

type Kho = 'sanPham' | 'donHang' | 'phieuKho' | 'thuChi' | 'nhatKy';
const KHO: Kho[] = ['sanPham', 'donHang', 'phieuKho', 'thuChi', 'nhatKy'];

/** Nhật ký: ai làm gì, lúc nào. Chỉ thêm, không sửa — để còn tra khi số liệu lệch. */
export type NhatKy = { id: string; luc: number; vai: VaiTro; viec: string; chiTiet: string };
/** Chủ: làm mọi việc. Nhân viên: tạo đơn, thu nợ, nhập hàng; không huỷ đơn, kiểm kho, xuất huỷ, khoá sổ. */
export type VaiTro = 'chu' | 'nhan-vien';
const KHOA_VAI = 'erp-vai-tro', KHOA_SO = 'erp-khoa-so-den';
export const docVai = (): VaiTro => { try { return localStorage.getItem(KHOA_VAI) === 'nhan-vien' ? 'nhan-vien' : 'chu'; } catch { return 'chu'; } };
export const luuVai = (v: VaiTro) => { try { localStorage.setItem(KHOA_VAI, v); } catch { /* bỏ qua */ } };
/** Ngày cuối của kỳ đã khoá (YYYY-MM-DD), rỗng = chưa khoá. Chứng từ có ngày ≤ mốc này không sửa được. */
export const docKhoaSo = () => { try { return localStorage.getItem(KHOA_SO) || ''; } catch { return ''; } };
function canChu(viec: string) { if (docVai() !== 'chu') throw new Error(`Chỉ chủ cửa hàng được ${viec}.`); }
function canMo(ngay: string) { const k = docKhoaSo(); if (k && ngay <= k) throw new Error(`Sổ đã khoá đến ${k.split('-').reverse().join('/')}, không ghi được chứng từ ngày ${ngay.split('-').reverse().join('/')}.`); }
const ghiNhat = (s: Record<Kho, IDBObjectStore>, viec: string, chiTiet: string) => s.nhatKy.put({ id: taoId(), luc: Date.now(), vai: docVai(), viec, chiTiet } satisfies NhatKy);
/** Khoá sổ đến hết ngày `den` (thường là cuối tháng). Mở lại chỉ được lùi mốc, vẫn ghi nhật ký. */
export async function khoaSo(den: string) {
  canChu('khoá sổ');
  const cu = docKhoaSo();
  try { if (den) localStorage.setItem(KHOA_SO, den); else localStorage.removeItem(KHOA_SO); } catch { /* bỏ qua */ }
  await giaoDich(async (s) => { ghiNhat(s, den ? 'Khoá sổ' : 'Mở sổ', `${cu || 'chưa khoá'} → ${den || 'chưa khoá'}`); });
}
let _db: Promise<IDBDatabase> | null = null;

function mo(): Promise<IDBDatabase> {
  if (_db) return _db;
  _db = new Promise((ok, loi) => {
    const r = indexedDB.open('revidapi-erp', 2);
    r.onupgradeneeded = () => { for (const k of KHO) if (!r.result.objectStoreNames.contains(k)) r.result.createObjectStore(k, { keyPath: 'id' }); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => { _db = null; loi(r.error); };
  });
  return _db;
}

const cho = <T,>(rq: IDBRequest<T>) => new Promise<T>((ok, loi) => { rq.onsuccess = () => ok(rq.result); rq.onerror = () => loi(rq.error); });

export async function docHet<T>(kho: Kho): Promise<T[]> {
  const db = await mo();
  return cho(db.transaction(kho, 'readonly').objectStore(kho).getAll() as IDBRequest<T[]>);
}
export async function ghi<T extends { id: string }>(kho: Kho, v: T) {
  const db = await mo();
  await cho(db.transaction(kho, 'readwrite').objectStore(kho).put(v));
}
export async function xoa(kho: Kho, id: string) {
  const db = await mo();
  await cho(db.transaction(kho, 'readwrite').objectStore(kho).delete(id));
}

/** Chạy nhiều bước ghi trong MỘT giao dịch: lỗi giữa chừng thì không bước nào được lưu. */
async function giaoDich(lam: (s: Record<Kho, IDBObjectStore>) => Promise<void>) {
  const db = await mo();
  const tx = db.transaction(KHO, 'readwrite');
  const s = Object.fromEntries(KHO.map((k) => [k, tx.objectStore(k)])) as Record<Kho, IDBObjectStore>;
  const xong = new Promise<void>((ok, loi) => { tx.oncomplete = () => ok(); tx.onerror = () => loi(tx.error); tx.onabort = () => loi(tx.error || new Error('Huỷ giao dịch')); });
  try { await lam(s); } catch (e) { tx.abort(); throw e; }
  await xong;
}

export const taoId = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2));
export const homNay = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
export const vnd = (n: number) => Math.round(n || 0).toLocaleString('vi-VN') + ' đ';

export const tienHang = (d: Pick<DonHang, 'dong'>) => d.dong.reduce((s, x) => s + x.sl * x.gia, 0);
export const tongDon = (d: DonHang) => Math.max(0, tienHang(d) - d.giam + d.phiShip);
/** Lãi gộp: tiền hàng − giảm giá − giá vốn. Phí ship thu hộ không tính là lãi. */
export const laiDon = (d: DonHang) => tienHang(d) - d.giam - d.dong.reduce((s, x) => s + x.sl * x.giaVon, 0);

export async function soDonTiep(): Promise<string> {
  const ds = await docHet<DonHang>('donHang');
  const max = ds.reduce((m, d) => /^DH\d+$/.test(d.so) ? Math.max(m, Number(d.so.slice(2))) : m, 0);
  return 'DH' + String(max + 1).padStart(4, '0');
}

/** Tạo đơn: trừ tồn từng dòng, ghi phiếu xuất, ghi thu nếu khách đã trả. Thiếu hàng thì báo, không lưu gì. */
export async function taoDon(d: DonHang, choAm = false) {
  canMo(d.ngay);
  if (choAm) canChu('bán âm kho');
  if (d.daThu > tongDon(d)) throw new Error('Số tiền đã thu lớn hơn tổng đơn.');
  const sp = new Map((await docHet<SanPham>('sanPham')).map((x) => [x.id, x]));
  const can = new Map<string, number>();
  for (const x of d.dong) can.set(x.spId, (can.get(x.spId) || 0) + x.sl);
  if (!choAm) for (const [id, sl] of can) {
    const p = sp.get(id);
    if (p && !theoDon(p) && p.ton < sl) throw new Error(`"${p.ten}" chỉ còn ${p.ton} ${p.dvt}, đơn cần ${sl}.`);
  }
  const t = Date.now();
  await giaoDich(async (s) => {
    for (const [id, sl] of can) {
      const p = sp.get(id); if (!p || theoDon(p)) continue;
      s.sanPham.put({ ...p, ton: p.ton - sl, sua: t });
      s.phieuKho.put({ id: taoId(), ngay: d.ngay, loai: 'ban', spId: id, sl: -sl, gia: p.giaVon, tonSau: p.ton - sl, ghiChu: d.so, tao: t } satisfies PhieuKho);
    }
    s.donHang.put(d);
    ghiNhat(s, 'Tạo đơn', `${d.so} · ${d.tenKhach || 'Khách lẻ'} · ${vnd(tongDon(d))}${choAm ? ' · cho âm kho' : ''}`);
    if (d.daThu > 0) s.thuChi.put({ id: taoId(), ngay: d.ngay, loai: 'thu', soTien: d.daThu, hangMuc: 'Bán hàng', ghiChu: `${d.so} · ${d.tenKhach || 'Khách lẻ'}`, donId: d.id, tao: t } satisfies ThuChi);
  });
}

/** Duyệt đơn chờ (chatbot chốt): cấp số đơn thật rồi chạy như đơn bán — trừ kho, ghi phiếu xuất. */
export async function duyetDon(id: string, choAm = false) {
  const d = (await docHet<DonHang>('donHang')).find((x) => x.id === id);
  if (!d || d.trangThai !== 'cho') return;
  await taoDon({ ...d, so: await soDonTiep(), ngay: homNay(), trangThai: 'xong', ghiChu: [d.ghiChu, (/^(SP|TT|NG|WEB)-/.test(d.so) ? 'Mã gốc ' : 'Từ chat ') + d.so].filter(Boolean).join(' · ') }, choAm);
}

/** Huỷ đơn: trả hàng về kho, xoá khoản thu gắn với đơn. Đơn giữ lại với trạng thái "huỷ" để còn tra. */
export async function huyDon(id: string) {
  const [ds, sps, tcs] = await Promise.all([docHet<DonHang>('donHang'), docHet<SanPham>('sanPham'), docHet<ThuChi>('thuChi')]);
  const d = ds.find((x) => x.id === id);
  if (!d || d.trangThai === 'huy') return;
  canChu('huỷ đơn');
  if (d.trangThai !== 'cho') canMo(d.ngay);
  if (d.trangThai === 'cho') { await ghi('donHang', { ...d, trangThai: 'huy' }); return; }
  const sp = new Map(sps.map((x) => [x.id, { ...x }]));
  const t = Date.now();
  await giaoDich(async (s) => {
    for (const x of d.dong) {
      const p = sp.get(x.spId); if (!p || theoDon(p)) continue;
      p.ton += x.sl; p.sua = t;
      s.phieuKho.put({ id: taoId(), ngay: homNay(), loai: 'huy-don', spId: x.spId, sl: x.sl, gia: x.giaVon, tonSau: p.ton, ghiChu: 'Huỷ ' + d.so, tao: t } satisfies PhieuKho);
    }
    for (const p of sp.values()) if (p.sua === t) s.sanPham.put(p);
    for (const c of tcs) if (c.donId === id) s.thuChi.delete(c.id);
    s.donHang.put({ ...d, trangThai: 'huy' });
    ghiNhat(s, 'Huỷ đơn', `${d.so} · ${vnd(tongDon(d))} · trả ${d.dong.reduce((n, x) => n + x.sl, 0)} món về kho`);
  });
}

/** Khách trả nốt nợ: cộng vào đơn và ghi thu. */
export async function thuNo(id: string, soTien: number) {
  const d = (await docHet<DonHang>('donHang')).find((x) => x.id === id);
  if (!d || soTien <= 0) return;
  canMo(homNay());
  const con = tongDon(d) - d.daThu;
  if (soTien > con) throw new Error(`Đơn ${d.so} chỉ còn nợ ${vnd(con)}.`);
  const t = Date.now();
  await giaoDich(async (s) => {
    s.donHang.put({ ...d, daThu: d.daThu + soTien });
    ghiNhat(s, 'Thu nợ', `${d.so} · ${vnd(soTien)} · còn ${vnd(con - soTien)}`);
    s.thuChi.put({ id: taoId(), ngay: homNay(), loai: 'thu', soTien, hangMuc: 'Thu nợ khách', ghiChu: `${d.so} · ${d.tenKhach || 'Khách lẻ'}`, donId: d.id, tao: t } satisfies ThuChi);
  });
}

/** Nhập hàng: cộng tồn, giá vốn bình quân gia quyền, ghi chi nếu trả tiền ngay. */
export async function nhapKho(spId: string, sl: number, gia: number, traTien: boolean, ghiChu = '') {
  const p = (await docHet<SanPham>('sanPham')).find((x) => x.id === spId);
  if (!p || sl <= 0) throw new Error('Chọn sản phẩm và số lượng lớn hơn 0.');
  const t = Date.now(), ngay = homNay();
  canMo(ngay);
  if (gia < 0) throw new Error('Giá nhập không được âm.');
  const tonDuong = Math.max(0, p.ton);
  const giaVon = tonDuong + sl > 0 ? Math.round((tonDuong * p.giaVon + sl * gia) / (tonDuong + sl)) : gia;
  await giaoDich(async (s) => {
    s.sanPham.put({ ...p, ton: p.ton + sl, giaVon, sua: t });
    ghiNhat(s, 'Nhập hàng', `${sl} ${p.dvt} ${p.ten} × ${vnd(gia)} · giá vốn ${vnd(p.giaVon)} → ${vnd(giaVon)}`);
    s.phieuKho.put({ id: taoId(), ngay, loai: 'nhap', spId, sl, gia, tonSau: p.ton + sl, ghiChu, tao: t } satisfies PhieuKho);
    if (traTien && sl * gia > 0) s.thuChi.put({ id: taoId(), ngay, loai: 'chi', soTien: sl * gia, hangMuc: 'Nhập hàng', ghiChu: `${sl} ${p.dvt} ${p.ten}${ghiChu ? ' · ' + ghiChu : ''}`, tao: t } satisfies ThuChi);
  });
}

/** Kiểm kho: đặt tồn theo số đếm thực tế, ghi phiếu chênh lệch. */
export async function kiemKho(spId: string, tonThuc: number) {
  const p = (await docHet<SanPham>('sanPham')).find((x) => x.id === spId);
  if (!p || tonThuc === p.ton) return;
  canChu('kiểm kho'); canMo(homNay());
  if (tonThuc < 0) throw new Error('Tồn thực tế không được âm.');
  const t = Date.now();
  await giaoDich(async (s) => {
    s.sanPham.put({ ...p, ton: tonThuc, sua: t });
    ghiNhat(s, 'Kiểm kho', `${p.ten}: ${p.ton} → ${tonThuc} (lệch ${vnd((tonThuc - p.ton) * p.giaVon)})`);
    s.phieuKho.put({ id: taoId(), ngay: homNay(), loai: 'kiem', spId, sl: tonThuc - p.ton, gia: p.giaVon, tonSau: tonThuc, ghiChu: `Kiểm kho: ${p.ton} → ${tonThuc}`, tao: t } satisfies PhieuKho);
  });
}

/** Xuất huỷ hàng hỏng/hết hạn: trừ tồn, ghi phiếu, không ghi thu chi (tiền đã chi lúc nhập). */
export async function xuatHuy(spId: string, sl: number, lyDo: string) {
  const p = (await docHet<SanPham>('sanPham')).find((x) => x.id === spId);
  if (!p || sl <= 0) throw new Error('Chọn sản phẩm và số lượng lớn hơn 0.');
  if (sl > p.ton) throw new Error(`"${p.ten}" chỉ còn ${p.ton} ${p.dvt}.`);
  canChu('xuất huỷ'); canMo(homNay());
  const t = Date.now();
  await giaoDich(async (s) => {
    s.sanPham.put({ ...p, ton: p.ton - sl, sua: t });
    ghiNhat(s, 'Xuất huỷ', `${sl} ${p.dvt} ${p.ten} · ${lyDo || 'Hàng hỏng'} · ${vnd(sl * p.giaVon)}`);
    s.phieuKho.put({ id: taoId(), ngay: homNay(), loai: 'xuat-huy', spId, sl: -sl, gia: p.giaVon, tonSau: p.ton - sl, ghiChu: lyDo || 'Hàng hỏng', tao: t } satisfies PhieuKho);
  });
}

/** Phiếu thu/chi tay (mặt bằng, lương…). Phiếu gắn đơn thì đi theo đơn, không sửa ở đây. */
export async function ghiPhieu(c: ThuChi) {
  if (c.soTien <= 0) throw new Error('Số tiền phải lớn hơn 0.');
  canMo(c.ngay);
  await giaoDich(async (s) => { s.thuChi.put({ ...c, tao: Date.now() }); ghiNhat(s, c.loai === 'thu' ? 'Phiếu thu' : 'Phiếu chi', `${c.hangMuc} · ${vnd(c.soTien)} · ${c.ghiChu}`); });
}
export async function xoaPhieu(c: ThuChi) {
  if (c.donId) throw new Error('Phiếu này gắn với đơn — huỷ đơn thay vì xoá phiếu.');
  canChu('xoá phiếu thu chi'); canMo(c.ngay);
  await giaoDich(async (s) => { s.thuChi.delete(c.id); ghiNhat(s, 'Xoá phiếu', `${c.loai} ${c.hangMuc} · ${vnd(c.soTien)} · ngày ${c.ngay}`); });
}

/** Lưu thẻ hàng. Mã đã có: tồn chỉ đổi qua nhập/kiểm kho; giá vốn sửa tay chỉ chủ, có ghi nhật ký. */
export async function luuSanPham(p: SanPham) {
  const cu = (await docHet<SanPham>('sanPham')).find((x) => x.id === p.id);
  const t = Date.now();
  if (cu && cu.ton !== p.ton) throw new Error('Tồn kho chỉ đổi qua Nhập hàng hoặc Kiểm kho, để sổ kho khớp.');
  if (cu && cu.giaVon !== p.giaVon) canChu('sửa giá vốn');
  if (p.giaVon < 0 || p.giaBan < 0 || p.ton < 0) throw new Error('Giá và tồn không được âm.');
  await giaoDich(async (s) => {
    s.sanPham.put({ ...p, sua: t });
    if (!cu && p.ton) s.phieuKho.put({ id: taoId(), ngay: homNay(), loai: 'kiem', spId: p.id, sl: p.ton, gia: p.giaVon, tonSau: p.ton, ghiChu: 'Tồn đầu khi tạo mã', tao: t } satisfies PhieuKho);
    const doi = cu ? [cu.giaVon !== p.giaVon && `giá vốn ${vnd(cu.giaVon)} → ${vnd(p.giaVon)}`, cu.giaBan !== p.giaBan && `giá bán ${vnd(cu.giaBan)} → ${vnd(p.giaBan)}`, cu.ten !== p.ten && `tên "${cu.ten}" → "${p.ten}"`].filter(Boolean).join(', ') : `tồn đầu ${p.ton}, vốn ${vnd(p.giaVon)}`;
    if (doi) ghiNhat(s, cu ? 'Sửa hàng' : 'Thêm hàng', `${p.ma} ${p.ten}: ${doi}`);
  });
}
export async function xoaSanPham(p: SanPham) {
  canChu('xoá mã hàng');
  await giaoDich(async (s) => { s.sanPham.delete(p.id); ghiNhat(s, 'Xoá hàng', `${p.ma} ${p.ten}`); });
}

/** Số dư quỹ đầu kỳ (kiểu sổ quỹ Sapo: cuối kỳ = đầu kỳ + thu − chi). Lưu cùng máy. */
const KHOA_QUY = 'revidapi-erp-quy-dau';
export const docQuyDau = () => { try { return Number(localStorage.getItem(KHOA_QUY)) || 0; } catch { return 0; } };
export const luuQuyDau = (n: number) => { try { localStorage.setItem(KHOA_QUY, String(Math.round(n) || 0)); } catch { /* bỏ qua */ } };

/** Sổ quỹ theo kỳ: tồn đầu kỳ tính từ số dư ban đầu + mọi thu chi trước kỳ. */
export function soQuy(tc: ThuChi[], tu: string, den: string, quyDau = docQuyDau()) {
  const truoc = tc.filter((c) => c.ngay < tu).reduce((s, c) => s + (c.loai === 'thu' ? c.soTien : -c.soTien), 0);
  const trong = tc.filter((c) => c.ngay >= tu && c.ngay <= den).sort((a, b) => a.ngay.localeCompare(b.ngay) || a.tao - b.tao);
  const thu = trong.filter((c) => c.loai === 'thu').reduce((s, c) => s + c.soTien, 0);
  const chi = trong.filter((c) => c.loai === 'chi').reduce((s, c) => s + c.soTien, 0);
  let du = quyDau + truoc;
  const dong = trong.map((c) => { du += c.loai === 'thu' ? c.soTien : -c.soTien; return { ...c, du }; });
  return { dauKy: quyDau + truoc, thu, chi, cuoiKy: quyDau + truoc + thu - chi, dong };
}

/** Công nợ khách kiểu báo cáo Sapo: nợ đầu kỳ, phát sinh tăng (đơn chưa trả đủ), giảm (đã thu), cuối kỳ. */
export function congNoKhach(dh: DonHang[], tc: ThuChi[], tu: string, den: string) {
  const m = new Map<string, { khoa: string; ten: string; sdt: string; dau: number; tang: number; giam: number; cuoi: number; don: number }>();
  const lay = (d: DonHang) => {
    const khoa = d.lienHeId || d.sdt || d.tenKhach || 'khach-le';
    if (!m.has(khoa)) m.set(khoa, { khoa, ten: d.tenKhach || 'Khách lẻ', sdt: d.sdt, dau: 0, tang: 0, giam: 0, cuoi: 0, don: 0 });
    return m.get(khoa)!;
  };
  // Gom phiếu "Thu nợ khách" theo đơn một lần — lọc lại cả sổ cho từng đơn thì 18k đơn × 14k phiếu treo trang vài giây.
  const thuNo = new Map<string, ThuChi[]>();
  for (const c of tc) if (c.donId && c.hangMuc === 'Thu nợ khách') thuNo.set(c.donId, [...(thuNo.get(c.donId) || []), c]);
  for (const d of dh) {
    if (d.trangThai !== 'xong') continue;
    const k = lay(d), tong = tongDon(d);
    // Phần trả ngay lúc tạo đơn không thành nợ; phần trả sau đi qua phiếu "Thu nợ khách".
    const traSau = thuNo.get(d.id) || [];
    const traNgay = d.daThu - traSau.reduce((s, c) => s + c.soTien, 0);
    const no = Math.max(0, tong - traNgay);
    if (d.ngay < tu) k.dau += no; else if (d.ngay <= den) { k.tang += no; k.don++; }
    for (const c of traSau) { if (c.ngay < tu) k.dau -= c.soTien; else if (c.ngay <= den) k.giam += c.soTien; }
  }
  const ds = [...m.values()].map((k) => ({ ...k, cuoi: k.dau + k.tang - k.giam })).filter((k) => k.dau || k.tang || k.giam);
  return ds.sort((a, b) => b.cuoi - a.cuoi);
}

export type TongQuan = {
  dtHomNay: number; laiHomNay: number; donHomNay: number; huyHomNay: number;
  dtThang: number; laiThang: number; donThang: number; huyThang: number;
  giaTriTon: number; sapHet: number; soSp: number; congNo: number;
  thuThang: number; chiThang: number; soKhach: number; soCoHoi: number; viecMo: number;
  theoNgay: { ngay: string; dt: number; lai: number }[];
  thuHomNay: number; chiHomNay: number; slHomNay: number;
  topSp: { ten: string; sl: number; dt: number }[]; sapHetDs: SanPham[];
};

export async function tongQuan(): Promise<TongQuan> {
  const [dh, sp, tc, lh, ch, vi] = await Promise.all([
    docHet<DonHang>('donHang'), docHet<SanPham>('sanPham'), docHet<ThuChi>('thuChi'),
    docCrm<{ id: string }>('lienHe'), docCrm<{ giaiDoan: string }>('coHoi'), docCrm<{ xong: boolean }>('viec'),
  ]);
  const hn = homNay(), thang = hn.slice(0, 7);
  const xong = dh.filter((d) => d.trangThai === 'xong');
  const cong = (ds: DonHang[], f: (d: DonHang) => number) => ds.reduce((s, d) => s + f(d), 0);
  const dHn = xong.filter((d) => d.ngay === hn), dTh = xong.filter((d) => d.ngay.startsWith(thang));
  const theoNgay = Array.from({ length: 14 }, (_, i) => {
    const n = new Date(Date.now() - (13 - i) * 86400000);
    const ngay = new Date(n.getTime() - n.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    const ds = xong.filter((d) => d.ngay === ngay);
    return { ngay: ngay.slice(8, 10) + '/' + ngay.slice(5, 7), dt: cong(ds, tongDon), lai: cong(ds, laiDon) };
  });
  return {
    dtHomNay: cong(dHn, tongDon), laiHomNay: cong(dHn, laiDon), donHomNay: dHn.length,
    huyHomNay: dh.filter((d) => d.trangThai === 'huy' && d.ngay === hn).length,
    dtThang: cong(dTh, tongDon), laiThang: cong(dTh, laiDon), donThang: dTh.length,
    huyThang: dh.filter((d) => d.trangThai === 'huy' && d.ngay.startsWith(thang)).length,
    giaTriTon: sp.reduce((s, p) => s + Math.max(0, p.ton) * p.giaVon, 0),
    sapHet: sp.filter(sapHet).length, soSp: sp.length,
    congNo: cong(xong, (d) => Math.max(0, tongDon(d) - d.daThu)),
    thuThang: tc.filter((c) => c.loai === 'thu' && c.ngay.startsWith(thang)).reduce((s, c) => s + c.soTien, 0),
    chiThang: tc.filter((c) => c.loai === 'chi' && c.ngay.startsWith(thang)).reduce((s, c) => s + c.soTien, 0),
    soKhach: lh.length, soCoHoi: ch.filter((c) => c.giaiDoan !== 'thang' && c.giaiDoan !== 'thua').length,
    viecMo: vi.filter((v) => !v.xong).length, theoNgay,
    thuHomNay: tc.filter((c) => c.loai === 'thu' && c.ngay === hn).reduce((s, c) => s + c.soTien, 0),
    chiHomNay: tc.filter((c) => c.loai === 'chi' && c.ngay === hn).reduce((s, c) => s + c.soTien, 0),
    slHomNay: dHn.reduce((s, d) => s + d.dong.reduce((a, x) => a + x.sl, 0), 0),
    topSp: [...dTh.flatMap((d) => d.dong).reduce((m, x) => { const v = m.get(x.ten) || { ten: x.ten, sl: 0, dt: 0 }; v.sl += x.sl; v.dt += x.sl * x.gia; return m.set(x.ten, v); }, new Map<string, { ten: string; sl: number; dt: number }>()).values()].sort((a, b) => b.dt - a.dt).slice(0, 5),
    sapHetDs: sp.filter(sapHet).sort((a, b) => a.ton - b.ton).slice(0, 6),
  };
}

/** Sao lưu CRM, ERP, nhân sự và vận hành vào một tệp — dữ liệu chỉ nằm trong trình duyệt này. */
export async function xuatTatCa(): Promise<string> {
  const erp: Record<string, unknown[]> = {};
  for (const k of KHO) erp[k] = await docHet(k);
  return JSON.stringify({ phienBan: 3, crm: JSON.parse(await xuatCrm()), erp, nhansu: await xuatNhanSu(), vanhanh: await xuatVanHanh() }, null, 1);
}

/** Nhập tệp sao lưu (bản cả bộ hoặc bản chỉ CRM cũ). Ghi đè theo id, không xoá bản ghi đang có. */
export async function nhapTatCa(chu: string): Promise<number> {
  const o = JSON.parse(chu) as { crm?: unknown; erp?: Record<string, unknown>; nhansu?: Record<string, { id: string }[]>; vanhanh?: Record<string, unknown> };
  let n = 0;
  if (!o.erp) return nhapCrm(chu);
  if (o.crm) n += await nhapCrm(JSON.stringify(o.crm));
  for (const k of KHO) {
    const ds = o.erp[k];
    if (!Array.isArray(ds)) continue;
    for (const v of ds) if (v && typeof v === 'object' && typeof (v as { id?: unknown }).id === 'string') { await ghi(k, v as { id: string }); n++; }
  }
  if (o.nhansu) { await nhapNhanSu(o.nhansu); n += Object.values(o.nhansu).reduce((s, d) => s + (Array.isArray(d) ? d.length : 0), 0); }
  if (o.vanhanh) n += await nhapVanHanh(o.vanhanh);
  return n;
}

/** Cho lib/dong-bo dùng chung kết nối (có sẵn schema) khi áp dữ liệu từ máy chủ. */
export { mo as moDb };

/** Ngưỡng 0 = hàng làm theo đơn (bánh kem, đồ uống pha): không theo dõi tồn, không báo sắp hết. */
export const sapHet = (p: SanPham) => p.tonMin > 0 && p.ton <= p.tonMin;
/** Hàng làm theo đơn: bán không trừ kho, huỷ không cộng lại, không chặn vì hết hàng. */
export const theoDon = (p: SanPham) => p.tonMin === 0 && p.ton <= 0;

/** 25/10/2026: mã nhập từ Excel nhận ngưỡng mặc định 5 dù chưa từng nhập kho, nên cả tiệm bánh
 *  66/67 mã báo "sắp hết". Mã tồn ≤ 0 chưa có phiếu kho nào thì đưa ngưỡng về 0. */
export async function boNguongHangTheoDon(): Promise<number> {
  const coPhieu = new Set((await docHet<PhieuKho>('phieuKho')).map((x) => x.spId));
  let n = 0;
  for (const p of await docHet<SanPham>('sanPham'))
    if (p.ton <= 0 && p.tonMin > 0 && !coPhieu.has(p.id)) { await ghi('sanPham', { ...p, tonMin: 0, sua: Date.now() }); n++; }
  return n;
}
