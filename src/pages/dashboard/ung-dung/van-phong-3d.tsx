import { useEffect, useMemo, useRef, useState } from 'react';
import KhungUngDung from './KhungUngDung';
import { docHet as docNs, ghi as ghiNs, type NhanVien } from '../../../lib/nhan-su-db';
import { ChonModel, lop, useModels } from './CongCuAI';
import { docHet, TT_VIEC, type CongViec } from '../../../lib/van-hanh-db';
import { the, ngayVN } from './erp-ui';
import { dungCanh, type NguoiCanh } from './van-phong-canh';

/**
 * Văn phòng 3D: mỗi phòng ban một khu, mỗi người một bàn. Dựng bằng three.js (van-phong-canh.ts).
 * Kéo để xoay, cuộn để phóng, bấm vào người để xem đang làm gì. Màu đèn trên đầu = trạng thái thật lấy từ Công việc.
 */
type Viec = CongViec & { tuViec?: string; aiDung?: number; aiNganSach?: number; xong?: number; sua?: number };
type TrangThai = 'lam' | 'duyet' | 'cho' | 'ranh';
const MAU: Record<TrangThai, string> = { lam: '#22c55e', duyet: '#3b82f6', cho: '#f59e0b', ranh: '#94a3b8' };
const CHU: Record<TrangThai, string> = { lam: 'Đang làm', duyet: 'Chờ chủ duyệt', cho: 'Có việc chờ', ranh: 'Rảnh' };
const MAU_KHU = ['#dbeafe', '#dcfce7', '#fef3c7', '#fce7f3', '#ede9fe', '#e0f2fe', '#fee2e2'];
const BAN = 70; // khoảng cách bàn (px)

const laAI = (n: NhanVien) => /^AI\b/.test(n.ten) || (n as { phongBan?: string }).phongBan === 'Nhân viên AI';

export default function VanPhong3D() {
  const [nv, setNv] = useState<NhanVien[]>([]);
  const [cv, setCv] = useState<Viec[]>([]);
  const [chon, setChon] = useState<string>('');
  const khung = useRef<HTMLDivElement>(null);
  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.key === 'Escape') setChon(''); }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);
  const phong = useMemo(() => {
    const m = new Map<string, NhanVien[]>();
    for (const n of nv) if (!laAI(n) && !n.nghi) { const p = n.phongBan || 'Chưa xếp phòng'; m.set(p, [...(m.get(p) || []), n]); }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [nv]);
  const canh = useRef<ReturnType<typeof dungCanh> | null>(null);

  useEffect(() => {
    const nap = () => void Promise.all([docNs<NhanVien>('nhanVien'), docHet<Viec>('congViec')]).then(([a, b]) => { setNv(a); setCv(b); });
    nap();
    const t = setInterval(nap, 5000);
    return () => clearInterval(t);
  }, []);

  const trangThai = useMemo(() => {
    const m = new Map<string, { tt: TrangThai; lam: Viec[]; cho: Viec[]; duyet: Viec[]; xong: Viec[] }>();
    for (const n of nv) m.set(n.id, { tt: 'ranh', lam: [], cho: [], duyet: [], xong: [] });
    for (const v of cv) {
      const o = v.nguoiId && m.get(v.nguoiId);
      if (!o) continue;
      if (v.tt === 'dang-lam') o.lam.push(v);
      else if (v.tt === 'can-lam') o.cho.push(v);
      else if (v.tt === 'cho-duyet') o.duyet.push(v);
      else if (v.tt === 'xong') o.xong.push(v);
    }
    for (const o of m.values()) {
      o.tt = o.lam.length ? 'lam' : o.duyet.length ? 'duyet' : o.cho.length ? 'cho' : 'ranh';
      o.cho.sort((a, b) => (a.han || '9').localeCompare(b.han || '9'));
      o.xong.sort((a, b) => (b.xong || 0) - (a.xong || 0));
    }
    return m;
  }, [nv, cv]);

  // Cảnh dựng lại chỉ khi danh sách người/phòng ban đổi; trạng thái đổi thì chỉ đổi màu.
  const khoa = nv.map((n) => n.id + '|' + ((n as { phongBan?: string }).phongBan || '')).join(',');
  const dsCanh: NguoiCanh[] = nv.map((n) => ({ id: n.id, ten: n.ten, ai: laAI(n), khu: (n as { phongBan?: string }).phongBan || 'Khác', tt: trangThai.get(n.id)?.tt || 'ranh' }));
  useEffect(() => {
    const el = khung.current; if (!el || !nv.length) return;
    const c = dungCanh(el, dsCanh, setChon); canh.current = c; c.capNhat(dsCanh);
    return () => { c.huy(); canh.current = null; };
  }, [khoa]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { canh.current?.capNhat(dsCanh); }, [trangThai]); // eslint-disable-line react-hooks/exhaustive-deps

  const nguoi = nv.find((n) => n.id === chon);
  const o = chon ? trangThai.get(chon) : undefined;
  const dem = { lam: 0, duyet: 0, cho: 0, ranh: 0 } as Record<TrangThai, number>;
  for (const t of trangThai.values()) dem[t.tt]++;

  return (
    <KhungUngDung duong="/dashboard/ung-dung/van-phong-3d" tieuDe="Văn phòng 3D" icon="ri-building-4-line"
      mo="Cả công ty trên một mặt sàn: ai đang làm, ai có việc chờ, ai rảnh. Bấm vào người để xem việc cụ thể.">
      <div className="flex flex-wrap gap-2 mb-3 text-sm">
        {(['lam', 'duyet', 'cho', 'ranh'] as TrangThai[]).map((t) => (
          <span key={t} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200">
            <i className="w-2.5 h-2.5 rounded-full" style={{ background: MAU[t] }} />{CHU[t]} <b className="tabular-nums">{dem[t]}</b>
          </span>
        ))}
        <span className="ml-auto text-xs text-gray-400 self-center">Kéo xoay · cuộn phóng · cập nhật mỗi 5 giây</span>
        <button type="button" onClick={() => canh.current?.toanCanh()} className="px-2.5 py-1 rounded-full bg-gray-900 text-white text-xs">Toàn cảnh</button>
      </div>

      <div className="grid xl:grid-cols-[1fr_340px] gap-4">
        <div ref={khung} className="relative overflow-hidden rounded-xl select-none" style={{ height: 'clamp(380px, 68vh, 680px)', background: '#151c2e' }}>
          {!nv.length && <div className="absolute inset-0 grid place-items-center text-sm text-gray-400">Chưa có nhân viên — thêm ở mục Nhân sự.</div>}
        </div>

        <aside className={`${the} p-4 text-sm`} style={{ maxHeight: 560, overflowY: 'auto' }}>
          {!nguoi || !o ? (
            <div className="text-gray-500 dark:text-gray-400">
              <p className="font-medium text-gray-700 dark:text-gray-200 mb-2">Bấm vào một người trên sàn</p>
              <p>Đèn xanh lá: đang làm. Xanh dương: làm xong, chờ chủ duyệt. Vàng: có việc nhưng chưa bắt đầu. Xám: không có việc. Bàn tím là nhân viên AI.</p>
              <div className="flex flex-wrap gap-1.5 mt-3">
                {nv.filter(laAI).map((n) => <button key={n.id} type="button" onClick={() => setChon(n.id)} className="px-2 py-1 rounded-full text-xs bg-violet-50 dark:bg-violet-950 text-violet-700 dark:text-violet-300"><i className="ri-robot-2-line" /> {n.ten}</button>)}
              </div>
              <h4 className="text-[11px] uppercase tracking-wider text-gray-400 mt-4 mb-1">Phòng ban</h4>
              {phong.map(([p, ds]) => (
                <div key={p} className="mb-1.5"><span className="text-xs font-medium text-gray-700 dark:text-gray-200">{p} · {ds.length}</span>
                  <div className="flex flex-wrap gap-1 mt-0.5">{ds.map((n) => <button key={n.id} type="button" onClick={() => setChon(n.id)} className="px-2 py-0.5 rounded-full text-xs bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200">{n.ten}</button>)}</div>
                </div>
              ))}
              <SuaNguoi phong={phong.map(([p]) => p)} onLuu={(v) => { setNv([...nv, v]); setChon(v.id); }} />
            </div>
          ) : (
            <div key={nguoi.id} style={{ animation: 'go .3s' }}>
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-full grid place-items-center text-white" style={{ background: laAI(nguoi) ? '#7c3aed' : '#2563eb' }}>
                  <i className={laAI(nguoi) ? 'ri-robot-2-line' : 'ri-user-line'} />
                </div>
                <div className="min-w-0">
                  <div className="font-semibold text-gray-900 dark:text-white truncate">{nguoi.ten}</div>
                  <div className="text-xs text-gray-500">{(nguoi as { chucVu?: string }).chucVu || ''} · {(nguoi as { phongBan?: string }).phongBan || ''}</div>
                </div>
                <span className="ml-auto shrink-0 text-xs px-2 py-0.5 rounded-full text-white whitespace-nowrap" style={{ background: MAU[o.tt] }}>{CHU[o.tt]}</span>
                <button type="button" onClick={() => setChon('')} title="Đóng (Esc)" aria-label="Đóng" className="shrink-0 w-8 h-8 rounded-full grid place-items-center text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"><i className="ri-close-line text-lg" /></button>
              </div>
              {!laAI(nguoi) && <SuaNguoi key={nguoi.id} n={nguoi} phong={phong.map(([p]) => p)} onLuu={(v) => setNv(nv.map((x) => x.id === v.id ? v : x))} />}
              {laAI(nguoi) && <CauHinhAI key={nguoi.id} n={nguoi} onLuu={(v) => { setNv(nv.map((x) => x.id === v.id ? v : x)); }} />}
              {laAI(nguoi) && (
                <p className="text-xs mb-3 text-violet-700 dark:text-violet-300">
                  Đã dùng {cv.filter((v) => v.nguoiId === nguoi.id).reduce((s, v) => s + (v.aiDung || 0), 0)} lượt AI trên các việc được giao.
                </p>
              )}
              {([['Đang làm', o.lam], ['Chờ duyệt', o.duyet], ['Việc chờ', o.cho], ['Xong gần đây', o.xong.slice(0, 5)]] as [string, Viec[]][]).map(([tieu, ds]) => ds.length ? (
                <section key={tieu} className="mb-3">
                  <h4 className="text-[11px] uppercase tracking-wider text-gray-400 mb-1">{tieu} · {ds.length}</h4>
                  <ul className="space-y-1.5">
                    {ds.slice(0, 8).map((v) => (
                      <li key={v.id} className="rounded-lg border border-gray-100 dark:border-gray-800 px-2.5 py-1.5">
                        <div className="text-gray-800 dark:text-gray-100">{v.ten}</div>
                        <div className="text-xs text-gray-400 flex gap-2">
                          <span>{TT_VIEC.find((t) => t.id === v.tt)?.ten}</span>
                          {v.han && <span className={v.tt !== 'xong' && v.han < new Date().toISOString().slice(0, 10) ? 'text-red-500' : ''}>hạn {ngayVN(v.han)}</span>}
                          {!!v.aiDung && <span>{v.aiDung} lượt AI</span>}
                        </div>
                        {laAI(nguoi) && v.moTa && <div className="text-xs text-gray-500 mt-1 line-clamp-3 whitespace-pre-line">{v.moTa.split(/\n\s*\n/).filter(Boolean).pop()?.slice(0, 220)}</div>}
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null)}
              {!o.lam.length && !o.cho.length && !o.duyet.length && !o.xong.length && <p className="text-gray-400">Chưa có việc nào được giao.</p>}
            </div>
          )}
        </aside>
      </div>
    </KhungUngDung>
  );
}

/** Cấu hình riêng một nhân viên AI: tên, model, nhiệm vụ. Máy chủ đọc aiModel/aiNhiemVu khi AI này làm việc. */
type NvAI = NhanVien & { aiModel?: string; aiNhiemVu?: string };
function CauHinhAI({ n, onLuu }: { n: NvAI; onLuu: (v: NvAI) => void }) {
  const m = useModels(n.aiModel || 'deepseek-v4-pro');
  const [ten, setTen] = useState(n.ten), [nv, setNv] = useState(n.aiNhiemVu || ''), [xong, setXong] = useState(false);
  const doi = ten !== n.ten || nv !== (n.aiNhiemVu || '') || (!!m.model && m.model !== (n.aiModel || m.model));
  async function luu() {
    const v = { ...n, ten: ten.trim() || n.ten, aiModel: m.model, aiNhiemVu: nv.trim() };
    await ghiNs('nhanVien', v); onLuu(v); setXong(true); setTimeout(() => setXong(false), 2500);
  }
  return (
    <details className="mb-3 rounded-lg border border-violet-200 dark:border-violet-900 px-3 py-2" open={!n.aiNhiemVu}>
      <summary className="cursor-pointer text-xs font-medium text-violet-700 dark:text-violet-300">Cấu hình AI · {n.aiModel || 'model chung'}</summary>
      <div className="mt-2 space-y-2">
        <label className="text-xs text-gray-500 block">Tên<input className={`${lop} mt-1`} value={ten} onChange={(e) => setTen(e.target.value)} /></label>
        <ChonModel {...m} />
        <label className="text-xs text-gray-500 block">Nhiệm vụ riêng
          <textarea className={`${lop} mt-1 min-h-[90px]`} value={nv} onChange={(e) => setNv(e.target.value)} placeholder="VD: Mỗi sáng kiểm hàng sắp hết, báo giá nhập; luôn trả lời ngắn, có bảng." />
        </label>
        <button type="button" disabled={!doi} onClick={() => void luu()} className="px-3 py-1.5 rounded-lg bg-violet-600 text-white text-xs disabled:opacity-40">{xong ? 'Đã lưu' : 'Lưu'}</button>
      </div>
    </details>
  );
}

/** Thêm người mới (không truyền n) hoặc sửa tên / chức vụ / phòng ban. Gõ tên phòng mới là có phòng ban mới. Lương, chấm công ở trang Nhân sự. */
function SuaNguoi({ n, phong, onLuu }: { n?: NhanVien; phong: string[]; onLuu: (v: NhanVien) => void }) {
  const [ten, setTen] = useState(n?.ten || ''), [chucVu, setChucVu] = useState(n?.chucVu || ''), [phongBan, setPhongBan] = useState(n?.phongBan || '');
  const [mo, setMo] = useState(false);
  async function luu() {
    if (!ten.trim()) return;
    const v: NhanVien = n ? { ...n, ten: ten.trim(), chucVu: chucVu.trim(), phongBan: phongBan.trim() }
      : { id: 'nv-' + Date.now().toString(36), ma: '', ten: ten.trim(), sdt: '', chucVu: chucVu.trim(), phongBan: phongBan.trim(), ngayVao: new Date().toISOString().slice(0, 10),
        kieuLuong: 'thang', luong: 0, phuCap: 0, baoHiem: 0, nghi: false, ghiChu: '', tao: Date.now() };
    await ghiNs('nhanVien', v); onLuu(v);
    if (!n) { setTen(''); setChucVu(''); setPhongBan(''); setMo(false); }
  }
  return (
    <details open={mo} onToggle={(e) => setMo((e.target as HTMLDetailsElement).open)} className="mt-3 mb-3 rounded-lg border border-gray-100 dark:border-gray-800 px-2.5 py-2">
      <summary className="cursor-pointer text-xs font-medium text-blue-600">{n ? 'Sửa thông tin' : '+ Thêm nhân viên'}</summary>
      <div className="space-y-2 mt-2">
        <input className={lop} placeholder="Họ tên" value={ten} onChange={(e) => setTen(e.target.value)} />
        <input className={lop} placeholder="Chức vụ" value={chucVu} onChange={(e) => setChucVu(e.target.value)} />
        <input className={lop} placeholder="Phòng ban (chọn hoặc gõ phòng mới)" list="ds-phong" value={phongBan} onChange={(e) => setPhongBan(e.target.value)} />
        <datalist id="ds-phong">{phong.map((p) => <option key={p} value={p} />)}</datalist>
        <div className="flex items-center justify-between">
          <a href="#/nhan-su" className="text-xs text-gray-500 underline">Lương, chấm công →</a>
          <button type="button" disabled={!ten.trim()} onClick={() => void luu()} className="px-3 py-1.5 rounded-lg text-xs bg-blue-600 text-white disabled:opacity-50">Lưu</button>
        </div>
      </div>
    </details>
  );
}
