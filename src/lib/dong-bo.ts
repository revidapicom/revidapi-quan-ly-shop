/**
 * Đồng bộ IndexedDB của bảng quản lý với máy chủ Kênh Chat (cùng máy hoặc máy trong công ty).
 * Mọi lệnh put/delete vào 4 kho dữ liệu được bắt ở IDBObjectStore, gom theo giao dịch,
 * chỉ gửi khi giao dịch đã lưu xong. Chiều về: hỏi /api/erp/doi theo số thứ tự (seq).
 * Nhờ vậy chatbot đọc đúng giá/tồn, còn tin khách, khách mới, đơn chốt từ chat hiện ngay ở đây.
 */
import { moDb as moErp } from './erp-db';
import { moDb as moCrm } from './crm-db';
import { moDb as moNhanSu } from './nhan-su-db';
import { moDb as moVanHanh } from './van-hanh-db';

const DB = new Set(['revidapi-erp', 'revidapi-crm', 'revidapi-nhansu', 'revidapi-vanhanh']);
const KHOA = 'revidapi-ket-noi';
export type Doi = { db: string; kho: string; id: string; v: unknown };
// vai 'chu' = toàn quyền; 'nv' = nhân viên, máy chủ chỉ gửi dữ liệu bộ phận mình. tuDong: chủ tự nối trên chính máy chạy Kênh Chat.
export type KetNoi = { url: string; phien: string; seq: number; may: string; vai?: 'chu' | 'nv'; ten?: string; boPhan?: string; tuDong?: boolean };
const MO: Record<string, () => Promise<IDBDatabase>> = { 'revidapi-erp': moErp, 'revidapi-crm': moCrm, 'revidapi-nhansu': moNhanSu, 'revidapi-vanhanh': moVanHanh };
export type TrangThai = { bat: boolean; loi: string; luc: number; choGui: number; moiVe: number; boQua: number };

const may = () => (crypto.randomUUID ? crypto.randomUUID() : String(Math.random())).slice(0, 12);
export function docKetNoi(): KetNoi | null {
  try { const v = JSON.parse(localStorage.getItem(KHOA) || 'null'); return v?.url && v?.phien ? v : null; } catch { return null; }
}
function luuKetNoi(k: KetNoi | null) { try { if (k) localStorage.setItem(KHOA, JSON.stringify(k)); else localStorage.removeItem(KHOA); } catch { /* bỏ qua */ } }

let tt: TrangThai = { bat: false, loi: '', luc: 0, choGui: 0, moiVe: 0, boQua: 0 };
const nghe = new Set<(t: TrangThai) => void>();
const bao = (t: Partial<TrangThai>) => { tt = { ...tt, ...t }; nghe.forEach((f) => f(tt)); };
export const trangThai = () => tt;
export function theoDoi(f: (t: TrangThai) => void) { nghe.add(f); return () => { nghe.delete(f); }; }

// ---- Bắt thay đổi ----
const tuMayChu = new WeakSet<IDBTransaction>();
const gom = new WeakMap<IDBTransaction, Doi[]>();
let hang: Doi[] = [];
let daCai = false;

function ghiNhan(store: IDBObjectStore, d: Omit<Doi, 'db' | 'kho'>) {
  const tx = store.transaction;
  if (!docKetNoi() || tuMayChu.has(tx) || !DB.has(tx.db.name)) return;
  let ds = gom.get(tx);
  if (!ds) {
    ds = []; gom.set(tx, ds);
    tx.addEventListener('complete', () => { hang.push(...ds!); bao({ choGui: hang.length }); hen(300); });
  }
  ds.push({ db: tx.db.name, kho: store.name, ...d });
}

function caiMoc() {
  if (daCai || typeof IDBObjectStore === 'undefined') return;
  daCai = true;
  const P = IDBObjectStore.prototype;
  const put = P.put, del = P.delete;
  P.put = function (this: IDBObjectStore, v: unknown, k?: IDBValidKey) {
    const r = put.call(this, v, k);
    const id = k ?? (v as { id?: unknown })?.id;
    if (id != null) ghiNhan(this, { id: String(id), v });
    return r;
  };
  P.delete = function (this: IDBObjectStore, k: IDBValidKey | IDBKeyRange) {
    const r = del.call(this, k);
    if (!(k instanceof IDBKeyRange)) ghiNhan(this, { id: String(k), v: null });
    return r;
  };
}

// ---- Gọi máy chủ ----
async function goi(k: KetNoi, duong: string, than?: unknown, lan = 0): Promise<any> {
  const r = await fetch(k.url.replace(/\/$/, '') + duong, {
    method: than === undefined ? 'GET' : 'POST',
    headers: { 'X-Phien': k.phien, ...(than === undefined ? {} : { 'Content-Type': 'application/json' }) },
    body: than === undefined ? undefined : JSON.stringify(than),
  });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) {
    // Kênh Chat khởi động lại là phiên cũ mất. Chủ trên chính máy đó thì xin phiên mới và gọi lại, khỏi bắt kết nối tay.
    if (!lan && k.vai !== 'nv') { const n = await tuNoi(k.url); if (n) { k.phien = n.phien; return goi(k, duong, than, 1); } }
    throw new Error('Phiên đăng nhập máy chủ đã hết — kết nối lại.');
  }
  if (!r.ok) throw new Error(j.loi || `Máy chủ trả ${r.status}`);
  return j;
}

export async function dangNhap(url: string, matKhau: string) {
  const goc = url.trim().replace(/\/$/, '');
  const r = await fetch(goc + '/api/dang-nhap', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ matKhau }) });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j?.phien) throw new Error(r.status === 401 || r.status === 403 ? 'Sai mật khẩu.' : r.status === 429 ? (j?.loi || 'Sai quá nhiều lần.') : 'Không đăng nhập được — kiểm địa chỉ và cho phép trang này trong KENH_BANG.');
  const k: KetNoi = { url: goc, phien: j.phien, seq: 0, may: may(), vai: j.vai === 'nv' ? 'nv' : 'chu', ten: j.ten, boPhan: j.boPhan };
  // Máy này có thể đang giữ dữ liệu của người khác (chủ, bộ phận khác): xoá sạch rồi kéo đúng phần mình được xem.
  if (k.vai === 'nv') await xoaHet();
  luuKetNoi(k);
  return k;
}

/** Chủ mở bảng ngay trên máy chạy Kênh Chat: máy chủ tự cấp phiên, không cần mật khẩu. Không được thì trả null. */
export async function tuNoi(url: string): Promise<KetNoi | null> {
  const goc = url.trim().replace(/\/$/, '');
  try {
    const r = await fetch(goc + '/api/tu-noi', { method: 'POST' });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j?.phien) return null;
    const cu = docKetNoi();
    const k: KetNoi = { url: goc, phien: j.phien, seq: cu?.url === goc && cu.vai !== 'nv' ? cu.seq : 0, may: cu?.may || may(), vai: 'chu', ten: j.ten, tuDong: true };
    luuKetNoi(k);
    return k;
  } catch { return null; }
}

export async function xoaHet() {
  for (const ten of DB) {
    const db = await MO[ten]();
    const kho = Array.from(db.objectStoreNames);
    if (!kho.length) continue;
    const tx = db.transaction(kho, 'readwrite'); tuMayChu.add(tx);
    for (const x of kho) tx.objectStore(x).clear();
    await new Promise<void>((ok, loi) => { tx.oncomplete = () => ok(); tx.onerror = () => loi(tx.error); });
  }
}
/** Nhân viên đăng xuất: xoá luôn dữ liệu trên máy (máy dùng chung). */
export async function dangXuat() { if (docKetNoi()?.vai === 'nv') await xoaHet(); ngatKetNoi(); }
export function ngatKetNoi() { luuKetNoi(null); hang = []; bao({ bat: false, loi: '', choGui: 0 }); }
export const mayChu = <T = Record<string, unknown>>(duong: string, than?: unknown): Promise<T> => {
  const k = docKetNoi(); if (!k) return Promise.reject(new Error('Chưa kết nối máy chủ.'));
  return goi(k, duong, than);
};

/** Áp thay đổi từ máy chủ vào IndexedDB, không để móc ghi lại lên máy chủ. */
async function apDung(doi: Doi[]) {
  const theoDb = new Map<string, Doi[]>();
  for (const d of doi) if (DB.has(d.db)) theoDb.set(d.db, [...(theoDb.get(d.db) || []), d]);
  for (const [ten, ds] of theoDb) {
    const db = await MO[ten]();
    const kho = [...new Set(ds.map((d) => d.kho))].filter((k) => db.objectStoreNames.contains(k));
    if (!kho.length) continue;
    const tx = db.transaction(kho, 'readwrite'); tuMayChu.add(tx);
    for (const d of ds) if (kho.includes(d.kho)) { const s = tx.objectStore(d.kho); if (d.v == null) s.delete(d.id); else s.put(d.v); }
    await new Promise<void>((ok, loi) => { tx.oncomplete = () => ok(); tx.onerror = () => loi(tx.error); });
  }
}

let tHen = 0; let dang = false; let daSo = false;
function hen(ms: number) { clearTimeout(tHen); tHen = window.setTimeout(() => void vong(), ms); }

async function vong() {
  const k = docKetNoi();
  if (!k) return;
  if (dang) { hen(500); return; }
  dang = true;
  try {
    while (hang.length) {
      const lo = hang.slice(0, 2000);
      const r = await goi(k, '/api/erp/ghi', { doi: lo, may: k.may }) as { bo?: number };
      hang = hang.slice(lo.length);
      if (r.bo) bao({ boQua: tt.boQua + r.bo });
    }
    // Mỗi lần mở trang so số bản ghi với máy chủ: kho nào trong trình duyệt thiếu (xoá dữ liệu trình duyệt,
    // ghi lỗi giữa chừng…) thì kéo lại từ đầu, kể cả bản ghi do chính máy này gửi lên — không thì nó mất hẳn.
    let keoLai = false;
    if (!daSo) {
      daSo = true;
      const sv = await goi(k, '/api/erp/dem') as { dem?: Record<string, number> };
      for (const [khoa, n] of Object.entries(sv.dem || {})) {
        const [ten, kho] = khoa.split('/');
        if (!MO[ten]) continue;
        const db = await MO[ten]();
        if (!db.objectStoreNames.contains(kho)) continue;
        const co = await new Promise<number>((ok) => { const r = db.transaction(kho).objectStore(kho).count(); r.onsuccess = () => ok(r.result); r.onerror = () => ok(n); });
        if (co < n) { keoLai = true; break; }
      }
      if (keoLai) luuKetNoi({ ...docKetNoi()!, seq: 0 });
    }
    let moi = 0;
    for (;;) {
      const cur = docKetNoi()!;
      const r = await goi(k, '/api/erp/doi?tu=' + cur.seq) as { seq: number; het: boolean; doi: (Doi & { nguon?: string })[] };
      const cuaNguoiKhac = keoLai ? r.doi : r.doi.filter((d) => d.nguon !== 'bang:' + k.may);
      if (cuaNguoiKhac.length) await apDung(cuaNguoiKhac);
      moi += cuaNguoiKhac.length;
      luuKetNoi({ ...cur, seq: r.seq });
      if (r.het) break;
    }
    bao({ bat: true, loi: '', luc: Date.now(), choGui: hang.length, moiVe: moi });
    if (moi) window.dispatchEvent(new CustomEvent('revidapi-dong-bo', { detail: moi }));
  } catch (e) {
    // Kênh Chat khởi động lại thì phiên cũ mất: chủ trên cùng máy tự nối lại, không phải gõ gì.
    if (k.vai !== 'nv' && /hết/.test(String(e)) && await tuNoi(k.url)) { dang = false; hen(200); return; }
    bao({ bat: true, loi: e instanceof Error ? e.message : String(e), choGui: hang.length });
  } finally { dang = false; }
  hen(document.hidden ? 30000 : 5000);
}

/** Đẩy toàn bộ dữ liệu đang có trong trình duyệt lên máy chủ (lần đầu nối). */
export async function dayHet(tienDo?: (n: number) => void) {
  const k = docKetNoi(); if (!k) throw new Error('Chưa kết nối máy chủ.');
  if (k.vai === 'nv') throw new Error('Chỉ chủ được đẩy toàn bộ dữ liệu.');
  let n = 0;
  for (const ten of DB) {
    const db = await MO[ten]();
    for (const kho of Array.from(db.objectStoreNames)) {
      const ds = await new Promise<{ id: string }[]>((ok, loi) => { const r = db.transaction(kho).objectStore(kho).getAll(); r.onsuccess = () => ok(r.result); r.onerror = () => loi(r.error); });
      for (let i = 0; i < ds.length; i += 5000) {
        await goi(k, '/api/erp/ghi', { doi: ds.slice(i, i + 5000).filter((x) => x?.id).map((v) => ({ db: ten, kho, id: String(v.id), v })), may: k.may });
        n += Math.min(5000, ds.length - i); tienDo?.(n);
      }
    }
  }
  return n;
}

export function batDongBo() { caiMoc(); if (docKetNoi()) hen(200); }
export const dongBoNgay = () => hen(0);
