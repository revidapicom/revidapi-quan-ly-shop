import { useRef, useState, type ReactNode } from 'react';
import { xuatTatCa, nhapTatCa } from '../../../lib/erp-db';

/** Mảnh giao diện dùng chung cho các trang ERP (kho, đơn, thu chi, báo cáo). */
export const o = 'w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm text-gray-800 dark:text-gray-100 focus:outline-none focus:border-[#2f9e44] focus:ring-2 focus:ring-[#2f9e44]/15';
export const the = 'rounded-2xl border border-gray-200/80 dark:border-gray-700 bg-white dark:bg-gray-900 shadow-[0_1px_2px_rgba(16,24,40,.04)]';
export const nut = 'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#2f9e44] hover:bg-[#2b8a3e] text-white text-sm font-medium disabled:opacity-40 transition-colors';
export const nutVien = 'inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-40';
export const nutNho = 'px-2 py-1 rounded-md text-xs border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800';
export const nhan = 'block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1';

/** Bảng màu thẻ chỉ số: mỗi loại số một màu cố định để mắt quen vị trí. */
const MAU = {
  xanh: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  lam: 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
  tim: 'bg-violet-500/10 text-violet-600 dark:text-violet-400',
  cam: 'bg-orange-500/10 text-orange-600 dark:text-orange-400',
  do: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
  vang: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
} as const;
export type Mau = keyof typeof MAU;

export function ChiSo({ icon, mau, nhan: t, so, phu }: { icon: string; mau: Mau; nhan: string; so: ReactNode; phu?: ReactNode }) {
  return (
    <div className={`${the} p-3.5 sm:p-4 flex flex-col sm:flex-row items-start gap-2 sm:gap-3 min-w-0`}>
      <span className={`w-10 h-10 rounded-xl grid place-items-center shrink-0 ${MAU[mau]}`}><i className={`${icon} text-xl`} /></span>
      <div className="min-w-0 w-full">
        <div className="text-xs text-gray-500 dark:text-gray-400 leading-snug">{t}</div>
        <div className="text-base sm:text-lg font-semibold text-gray-900 dark:text-gray-50 tabular-nums break-words">{so}</div>
        {phu && <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 leading-snug">{phu}</div>}
      </div>
    </div>
  );
}

export function Tabs<T extends string>({ ds, chon, dat }: { ds: { id: T; ten: string; icon: string; dem?: number }[]; chon: T; dat: (t: T) => void }) {
  return (
    <div role="tablist" className="flex gap-1 p-1 rounded-xl bg-gray-100 dark:bg-gray-800 overflow-x-auto [scrollbar-width:none] mb-4">
      {ds.map((t) => (
        <button key={t.id} role="tab" aria-selected={chon === t.id} type="button" onClick={() => dat(t.id)}
          className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm transition-colors ${chon === t.id ? 'bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-50 shadow-sm font-medium' : 'text-gray-600 dark:text-gray-300 hover:text-gray-900'}`}>
          <i className={t.icon} />{t.ten}
          {t.dem != null && <span className="text-[11px] px-1.5 rounded-full bg-gray-200/80 dark:bg-gray-700 tabular-nums">{t.dem}</span>}
        </button>
      ))}
    </div>
  );
}

export function Trong({ icon, tieuDe, mo, children }: { icon: string; tieuDe: string; mo: string; children?: ReactNode }) {
  return (
    <div className="py-12 px-4 text-center">
      <span className="w-14 h-14 mx-auto rounded-2xl bg-gray-100 dark:bg-gray-800 text-gray-400 grid place-items-center"><i className={`${icon} text-2xl`} /></span>
      <div className="mt-3 font-medium text-gray-800 dark:text-gray-100">{tieuDe}</div>
      <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 max-w-sm mx-auto">{mo}</p>
      {children && <div className="mt-4 flex justify-center gap-2">{children}</div>}
    </div>
  );
}

/** Bảng cuộn ngang riêng, trang không bị kéo ngang trên điện thoại. */
export function Bang({ dau, children }: { dau: (string | [string, 'phai'])[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead><tr className="text-left text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400 border-b border-gray-100 dark:border-gray-800">
          {dau.map((d) => { const [t, p] = Array.isArray(d) ? d : [d, '']; return <th key={t} className={`px-3 py-2.5 font-medium whitespace-nowrap ${p ? 'text-right' : ''}`}>{t}</th>; })}
        </tr></thead>
        <tbody className="divide-y divide-gray-100 dark:divide-gray-800 [&_td]:px-3 [&_td]:py-2.5 [&_tr:hover]:bg-gray-50/70 dark:[&_tr:hover]:bg-gray-800/40">{children}</tbody>
      </table>
    </div>
  );
}

export function Hop({ mo, dong, tieuDe, children }: { mo: boolean; dong: () => void; tieuDe: string; children: ReactNode }) {
  if (!mo) return null;
  return (
    <div className="fixed inset-0 z-50 bg-black/40 grid place-items-end sm:place-items-center p-0 sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) dong(); }} onKeyDown={(e) => { if (e.key === 'Escape') dong(); }}>
      <div role="dialog" aria-modal="true" aria-label={tieuDe} className="w-full sm:max-w-lg max-h-[90vh] overflow-y-auto bg-white dark:bg-gray-900 rounded-t-2xl sm:rounded-2xl p-5 shadow-xl">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-gray-900 dark:text-gray-50">{tieuDe}</h2>
          <button type="button" aria-label="Đóng" onClick={dong} className="w-8 h-8 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500"><i className="ri-close-line text-lg" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Sao lưu / nhập cả CRM + ERP một tệp: dữ liệu chỉ nằm ở trình duyệt nên khách phải tự giữ. */
export function SaoLuu({ xong }: { xong: () => void }) {
  const tep = useRef<HTMLInputElement>(null);
  const [bao, setBao] = useState('');
  const tai = async () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([await xuatTatCa()], { type: 'application/json' }));
    a.download = `ban-hang-sao-luu-${new Date().toISOString().slice(0, 10)}.json`;
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    setBao('Đã tải tệp sao lưu.');
  };
  const nhap = async (f?: File) => {
    if (!f) return;
    try { setBao(`Đã nhập ${await nhapTatCa(await f.text())} bản ghi.`); xong(); } catch { setBao('Tệp không đúng định dạng sao lưu.'); }
    if (tep.current) tep.current.value = '';
  };
  return (
    <div className="flex items-center gap-2 flex-wrap">
      <button type="button" className={nutVien} onClick={() => void tai()}><i className="ri-download-2-line" />Sao lưu</button>
      <button type="button" className={nutVien} onClick={() => tep.current?.click()}><i className="ri-upload-2-line" />Nhập</button>
      <input ref={tep} type="file" accept="application/json,.json" hidden onChange={(e) => void nhap(e.target.files?.[0])} />
      {bao && <span className="text-xs text-gray-500" role="status">{bao}</span>}
    </div>
  );
}

export const boDau = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();
export const so = (v: string) => Number(String(v).replace(/[^\d-]/g, '')) || 0;
export const ngayVN = (s: string) => s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : '';
