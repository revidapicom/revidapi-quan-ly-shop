/** Nhân sự — nhân viên, chấm công, bảng lương. Lưu IndexedDB riêng `revidapi-nhansu` để không phải nâng phiên bản DB ERP. */
export type NhanVien = {
  id: string; ma: string; ten: string; sdt: string; chucVu: string; phongBan: string; ngayVao: string;
  kieuLuong: 'thang' | 'ngay' | 'gio'; luong: number; phuCap: number; baoHiem: number; nghi: boolean; ghiChu: string; tao: number;
};
/** Một ô chấm công: trạng thái ngày + giờ tăng ca. id = `${nvId}|${ngay}`. */
export type TrangThaiCong = 'di' | 'nua' | 'phep' | 'vang' | 'muon';
export type ChamCong = { id: string; nvId: string; ngay: string; tt: TrangThaiCong; gio: number; tangCa: number };
export type DongLuong = {
  id: string; thang: string; nvId: string; ten: string; cong: number; congChuan: number; tangCa: number;
  luongCong: number; phuCap: number; thuong: number; khauTru: number; baoHiem: number; thucLinh: number;
  daTra: boolean; thuChiId?: string;
};

export const TT_CONG: Record<TrangThaiCong, { ten: string; ky: string; cong: number; mau: string }> = {
  di: { ten: 'Đi làm', ky: '✓', cong: 1, mau: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' },
  muon: { ten: 'Đi muộn', ky: 'M', cong: 1, mau: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' },
  nua: { ten: 'Nửa ngày', ky: '½', cong: 0.5, mau: 'bg-sky-500/15 text-sky-700 dark:text-sky-300' },
  phep: { ten: 'Nghỉ phép (có lương)', ky: 'P', cong: 1, mau: 'bg-violet-500/15 text-violet-700 dark:text-violet-300' },
  vang: { ten: 'Vắng', ky: 'V', cong: 0, mau: 'bg-rose-500/15 text-rose-700 dark:text-rose-300' },
};

type Kho = 'nhanVien' | 'chamCong' | 'bangLuong';
const KHO: Kho[] = ['nhanVien', 'chamCong', 'bangLuong'];
let _db: Promise<IDBDatabase> | null = null;
function mo() {
  _db ??= new Promise((ok, loi) => {
    const r = indexedDB.open('revidapi-nhansu', 1);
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

/** Số ngày trong tháng `YYYY-MM`, và công chuẩn = số ngày trừ Chủ nhật. */
export function ngayTrongThang(thang: string): string[] {
  const [y, m] = thang.split('-').map(Number);
  const n = new Date(y, m, 0).getDate();
  return Array.from({ length: n }, (_, i) => `${thang}-${String(i + 1).padStart(2, '0')}`);
}
export const laChuNhat = (ngay: string) => new Date(ngay + 'T00:00:00').getDay() === 0;
export const congChuan = (thang: string) => ngayTrongThang(thang).filter((d) => !laChuNhat(d)).length;

/**
 * Lương = phần theo công + phụ cấp + thưởng − khấu trừ − bảo hiểm.
 * Lương tháng: luong × công / công chuẩn; lương ngày: luong × công; lương giờ: luong × giờ.
 * Tăng ca tính 150% đơn giá giờ (đơn giá giờ của lương tháng = luong / công chuẩn / 8).
 */
export function tinhLuong(nv: NhanVien, thang: string, cc: ChamCong[], thuong = 0, khauTru = 0): DongLuong {
  const cua = cc.filter((c) => c.nvId === nv.id && c.ngay.startsWith(thang));
  const cong = cua.reduce((s, c) => s + TT_CONG[c.tt].cong, 0);
  const gio = cua.reduce((s, c) => s + (TT_CONG[c.tt].cong ? c.gio || 8 * TT_CONG[c.tt].cong : 0), 0);
  const tangCa = cua.reduce((s, c) => s + (c.tangCa || 0), 0);
  const chuan = congChuan(thang);
  const donGiaGio = nv.kieuLuong === 'thang' ? nv.luong / chuan / 8 : nv.kieuLuong === 'ngay' ? nv.luong / 8 : nv.luong;
  const theoCong = nv.kieuLuong === 'thang' ? nv.luong * cong / chuan : nv.kieuLuong === 'ngay' ? nv.luong * cong : nv.luong * gio;
  const luongCong = Math.round(theoCong + tangCa * donGiaGio * 1.5);
  const thucLinh = Math.max(0, luongCong + nv.phuCap + thuong - khauTru - nv.baoHiem);
  return { id: `${thang}|${nv.id}`, thang, nvId: nv.id, ten: nv.ten, cong, congChuan: chuan, tangCa, luongCong, phuCap: nv.phuCap, thuong, khauTru, baoHiem: nv.baoHiem, thucLinh, daTra: false };
}

export async function xuatNhanSu() {
  const [nhanVien, chamCong, bangLuong] = await Promise.all(KHO.map((k) => docHet(k)));
  return { nhanVien, chamCong, bangLuong };
}
export async function nhapNhanSu(d: Partial<Record<Kho, { id: string }[]>>) {
  for (const k of KHO) for (const v of d[k] || []) await ghi(k, v);
}

/** Cho lib/dong-bo dùng chung kết nối (có sẵn schema) khi áp dữ liệu từ máy chủ. */
export { mo as moDb };
