/**
 * CRM mini: dữ liệu nằm trong IndexedDB của chính trình duyệt khách (không lên máy chủ).
 * Mô hình dữ liệu (liên hệ, cơ hội theo giai đoạn + thứ tự kéo thả, ghi chú, việc cần làm)
 * học từ Atomic CRM / realtimex-crm — MIT, © Marmelab & RealTimeX. Mã viết lại, không chép.
 */

export type LienHe = {
  id: string; ten: string; email: string; sdt: string; congTy: string;
  nhan: string[]; ghiChu: string; tao: number; sua: number;
};
export type GiaiDoan = 'moi' | 'lien-he' | 'bao-gia' | 'thuong-luong' | 'thang' | 'thua';
export type CoHoi = {
  id: string; ten: string; lienHeId: string; giaiDoan: GiaiDoan; giaTri: number;
  ngayChot: string; thuTu: number; tao: number; sua: number;
};
export type GhiChu = { id: string; doiTuong: string; noiDung: string; tao: number };
export type Viec = { id: string; doiTuong: string; noiDung: string; han: string; xong: boolean; tao: number };

export const GIAI_DOAN: { id: GiaiDoan; ten: string }[] = [
  { id: 'moi', ten: 'Mới' },
  { id: 'lien-he', ten: 'Đã liên hệ' },
  { id: 'bao-gia', ten: 'Báo giá' },
  { id: 'thuong-luong', ten: 'Thương lượng' },
  { id: 'thang', ten: 'Chốt được' },
  { id: 'thua', ten: 'Mất' },
];

type Kho = 'lienHe' | 'coHoi' | 'ghiChu' | 'viec';
const KHO: Kho[] = ['lienHe', 'coHoi', 'ghiChu', 'viec'];
let _db: Promise<IDBDatabase> | null = null;

function mo(): Promise<IDBDatabase> {
  if (_db) return _db;
  _db = new Promise((ok, loi) => {
    const r = indexedDB.open('revidapi-crm', 1);
    r.onupgradeneeded = () => { for (const k of KHO) if (!r.result.objectStoreNames.contains(k)) r.result.createObjectStore(k, { keyPath: 'id' }); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => { _db = null; loi(r.error); };
  });
  return _db;
}

async function giaoDich<T>(kho: Kho, kieu: IDBTransactionMode, lam: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await mo();
  return new Promise((ok, loi) => {
    const rq = lam(db.transaction(kho, kieu).objectStore(kho));
    rq.onsuccess = () => ok(rq.result);
    rq.onerror = () => loi(rq.error);
  });
}

export const docHet = <T>(kho: Kho) => giaoDich<T[]>(kho, 'readonly', (s) => s.getAll() as IDBRequest<T[]>);
export const ghi = <T extends { id: string }>(kho: Kho, v: T) => giaoDich(kho, 'readwrite', (s) => s.put(v));
export const xoa = (kho: Kho, id: string) => giaoDich(kho, 'readwrite', (s) => s.delete(id));
export const taoId = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2));

/** Xoá liên hệ kéo theo ghi chú, việc và cơ hội của họ — không để bản ghi mồ côi. */
export async function xoaLienHe(id: string) {
  const [ch, gc, vi] = await Promise.all([docHet<CoHoi>('coHoi'), docHet<GhiChu>('ghiChu'), docHet<Viec>('viec')]);
  const coHoiId = ch.filter((c) => c.lienHeId === id).map((c) => c.id);
  const lienQuan = new Set([id, ...coHoiId]);
  await Promise.all([
    ...coHoiId.map((x) => xoa('coHoi', x)),
    ...gc.filter((g) => lienQuan.has(g.doiTuong)).map((g) => xoa('ghiChu', g.id)),
    ...vi.filter((v) => lienQuan.has(v.doiTuong)).map((v) => xoa('viec', v.id)),
    xoa('lienHe', id),
  ]);
}

/** Sao lưu: một tệp JSON chứa cả 4 kho, vì dữ liệu chỉ nằm trong trình duyệt này. */
export async function xuatJson(): Promise<string> {
  const o: Record<string, unknown[]> = { phienBan: [1] };
  for (const k of KHO) o[k] = await docHet(k);
  return JSON.stringify(o, null, 1);
}

/** Nhập tệp sao lưu: ghi đè theo id, không xoá bản ghi đang có. Trả số bản ghi đã nhập. */
export async function nhapJson(chu: string): Promise<number> {
  const o = JSON.parse(chu) as Record<string, unknown>;
  let n = 0;
  for (const k of KHO) {
    const ds = o[k];
    if (!Array.isArray(ds)) continue;
    for (const v of ds) if (v && typeof v === 'object' && typeof (v as { id?: unknown }).id === 'string') { await ghi(k, v as { id: string }); n++; }
  }
  return n;
}

export const vnd = (n: number) => (n || 0).toLocaleString('vi-VN') + ' đ';

/** Cho lib/dong-bo dùng chung kết nối (có sẵn schema) khi áp dữ liệu từ máy chủ. */
export { mo as moDb };
