/**
 * Vận hành công ty kiểu Lark rút gọn: dự án & công việc, duyệt đơn, hộp chat khách, tài liệu nội bộ, lịch họp.
 * IndexedDB riêng `revidapi-vanhanh`, cùng cách lưu với erp-db/nhan-su-db (dữ liệu chỉ ở trình duyệt khách).
 */
export type DuAn = { id: string; ten: string; mau: string; tao: number };
export type TrangThaiViec = 'can-lam' | 'dang-lam' | 'cho-duyet' | 'xong';
export type CongViec = {
  id: string; duAnId: string; ten: string; moTa: string; nguoiId: string; han: string;
  uuTien: 'thap' | 'vua' | 'cao'; tt: TrangThaiViec; tao: number; xong?: number;
};
export type LoaiDon = 'nghi-phep' | 'tam-ung' | 'de-nghi-chi' | 'tang-ca' | 'khac';
export type DonDuyet = {
  id: string; loai: LoaiDon; nguoiId: string; tu: string; den: string; soTien: number; gio: number;
  lyDo: string; tt: 'cho' | 'duyet' | 'tu-choi'; yKien: string; tao: number; xuLy?: number; thuChiId?: string;
};
export type KenhChat = 'zalo' | 'facebook' | 'telegram' | 'website' | 'dien-thoai' | 'khac';
export type TinNhan = { tu: 'khach' | 'shop'; chu: string; luc: number };
export type HoiThoai = {
  id: string; kenh: KenhChat; ten: string; lienHeId: string; nguoiId: string;
  tt: 'moi' | 'dang' | 'xong'; tin: TinNhan[]; sua: number;
};
export type TaiLieu = { id: string; thuMuc: string; ten: string; noiDung: string; sua: number };
export type LichHop = {
  id: string; ten: string; ngay: string; gio: string; phut: number; diaDiem: string;
  nguoiIds: string[]; ghiChu: string; bienBan: string; tao: number;
};

export const TT_VIEC: { id: TrangThaiViec; ten: string; mau: string }[] = [
  { id: 'can-lam', ten: 'Cần làm', mau: 'bg-gray-400' },
  { id: 'dang-lam', ten: 'Đang làm', mau: 'bg-sky-500' },
  { id: 'cho-duyet', ten: 'Chờ duyệt', mau: 'bg-amber-500' },
  { id: 'xong', ten: 'Xong', mau: 'bg-emerald-500' },
];
export const TEN_UU_TIEN = { thap: 'Thấp', vua: 'Vừa', cao: 'Cao' } as const;
export const TEN_DON: Record<LoaiDon, { ten: string; icon: string }> = {
  'nghi-phep': { ten: 'Nghỉ phép', icon: 'ri-calendar-close-line' },
  'tam-ung': { ten: 'Tạm ứng lương', icon: 'ri-hand-coin-line' },
  'de-nghi-chi': { ten: 'Đề nghị thanh toán', icon: 'ri-bill-line' },
  'tang-ca': { ten: 'Đăng ký tăng ca', icon: 'ri-time-line' },
  khac: { ten: 'Đề xuất khác', icon: 'ri-file-list-2-line' },
};
export const TEN_KENH: Record<KenhChat, { ten: string; icon: string }> = {
  zalo: { ten: 'Zalo', icon: 'ri-chat-3-line' },
  facebook: { ten: 'Facebook', icon: 'ri-messenger-line' },
  telegram: { ten: 'Telegram', icon: 'ri-telegram-line' },
  website: { ten: 'Website', icon: 'ri-global-line' },
  'dien-thoai': { ten: 'Điện thoại', icon: 'ri-phone-line' },
  khac: { ten: 'Khác', icon: 'ri-question-answer-line' },
};

type Kho = 'duAn' | 'congViec' | 'donDuyet' | 'hoiThoai' | 'taiLieu' | 'lichHop';
const KHO: Kho[] = ['duAn', 'congViec', 'donDuyet', 'hoiThoai', 'taiLieu', 'lichHop'];
let _db: Promise<IDBDatabase> | null = null;
function mo() {
  _db ??= new Promise((ok, loi) => {
    const r = indexedDB.open('revidapi-vanhanh', 1);
    r.onupgradeneeded = () => { for (const k of KHO) if (!r.result.objectStoreNames.contains(k)) r.result.createObjectStore(k, { keyPath: 'id' }); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => { _db = null; loi(r.error); };
  });
  return _db;
}
const cho = <T,>(r: IDBRequest<T>) => new Promise<T>((ok, loi) => { r.onsuccess = () => ok(r.result); r.onerror = () => loi(r.error); });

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

export async function xuatVanHanh() {
  const o: Record<string, unknown[]> = {};
  for (const k of KHO) o[k] = await docHet(k);
  return o;
}
export async function nhapVanHanh(d: Record<string, unknown>): Promise<number> {
  let n = 0;
  for (const k of KHO) {
    const ds = d[k];
    if (Array.isArray(ds)) for (const v of ds) if (v && typeof (v as { id?: unknown }).id === 'string') { await ghi(k, v as { id: string }); n++; }
  }
  return n;
}

/** Danh sách ngày từ `tu` đến `den` (cả hai đầu), dùng khi duyệt đơn nghỉ để ghi chấm công. */
export function cacNgay(tu: string, den: string): string[] {
  const ra: string[] = [];
  const d = new Date(tu + 'T00:00:00'), cuoi = new Date((den || tu) + 'T00:00:00');
  for (let i = 0; d <= cuoi && i < 62; i++, d.setDate(d.getDate() + 1))
    ra.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
  return ra;
}

/** Lấy mảng JSON đầu tiên trong câu trả lời AI (model hay bọc ```json). */
export function docMang<T>(s: string): T[] {
  const m = /\[[\s\S]*\]/.exec(s.replace(/```json|```/g, ''));
  if (!m) return [];
  try { const v = JSON.parse(m[0]); return Array.isArray(v) ? v : []; } catch { return []; }
}

/** Cho lib/dong-bo dùng chung kết nối (có sẵn schema) khi áp dữ liệu từ máy chủ. */
export { mo as moDb };
