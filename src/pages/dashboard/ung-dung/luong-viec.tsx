import { useEffect, useMemo, useState } from 'react';
import KhungUngDung from './KhungUngDung';
import { docHet as docNs, type NhanVien } from '../../../lib/nhan-su-db';
import { docHet, TT_VIEC, type CongViec } from '../../../lib/van-hanh-db';
import { the, ChiSo, Trong, ngayVN } from './erp-ui';

/**
 * Luồng việc: mỗi mục tiêu là một cây — ai giao cho ai, đến bậc nào, AI Điều hành duyệt chưa,
 * đã tiêu bao nhiêu lượt AI. Cột = bậc giao việc, thẻ hiện dần theo kiểu animate-ui (chỉ CSS).
 */
type Viec = CongViec & { goc?: string; tuViec?: string; chuoi?: number; aiDung?: number; aiNganSach?: number; lamLai?: number; treo?: number };
const NGAN_SACH = 40;
const dau = (v: Viec) => ({
  duyet: v.moTa?.includes('✓ AI Điều hành đã duyệt'),
  chuaDat: v.moTa?.includes('chưa đạt'),
  vong: v.moTa?.includes('Chặn vòng'),
  hetTien: v.moTa?.includes('hết ngân sách'),
});

export default function LuongViec() {
  const [cv, setCv] = useState<Viec[]>([]);
  const [nv, setNv] = useState<NhanVien[]>([]);
  const [chon, setChon] = useState('');
  useEffect(() => {
    const nap = () => void Promise.all([docHet<Viec>('congViec'), docNs<NhanVien>('nhanVien')]).then(([a, b]) => { setCv(a); setNv(b); });
    nap();
    const t = setInterval(nap, 5000);
    return () => clearInterval(t);
  }, []);
  const ten = (id: string) => nv.find((n) => n.id === id)?.ten || (id ? id : 'Chưa giao');
  const laAi = (id: string) => id.startsWith('ai-');
  const goc = useMemo(() => cv.filter((v) => !v.tuViec && cv.some((c) => (c.goc || '') === v.id)).sort((a, b) => b.tao - a.tao), [cv]);
  const mt = goc.find((g) => g.id === chon) || goc[0];
  const cay = useMemo(() => {
    if (!mt) return [] as Viec[][];
    const bac: Viec[][] = [[mt]];
    let tang = [mt];
    for (;;) {
      const sau = cv.filter((c) => tang.some((t) => t.id === c.tuViec));
      if (!sau.length) break;
      bac.push(sau); tang = sau;
    }
    return bac;
  }, [cv, mt]);
  const het = cay.flat().slice(1);
  const dung = mt?.aiDung || 0, tran = mt?.aiNganSach || NGAN_SACH;

  return (
    <KhungUngDung duong="/dashboard/ung-dung/luong-viec" tieuDe="Luồng việc" icon="ri-flow-chart"
      mo="Ai giao việc cho ai, AI Điều hành duyệt chưa, mỗi mục tiêu đã tiêu bao nhiêu lượt AI.">
      <style>{`@keyframes hienLen{from{opacity:0;transform:translateY(8px) scale(.98)}to{opacity:1;transform:none}}
        .hien{animation:hienLen .35s cubic-bezier(.2,.8,.2,1) both}
        @media (prefers-reduced-motion:reduce){.hien{animation:none}}`}</style>
      {!mt ? <div className={the}><Trong icon="ri-flow-chart" tieuDe="Chưa có luồng nào" mo="Giao một mục tiêu cho AI Điều hành ở trang Công việc, luồng sẽ hiện ở đây." /></div> : <>
        <div className="flex gap-2 overflow-x-auto [scrollbar-width:none] mb-4">
          {goc.map((g) => (
            <button key={g.id} type="button" onClick={() => setChon(g.id)}
              className={`shrink-0 max-w-[16rem] truncate px-3 py-1.5 rounded-full text-sm border transition-all duration-200 ${g.id === mt.id ? 'bg-gray-900 text-white border-gray-900 dark:bg-white dark:text-gray-900 scale-[1.02]' : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:border-gray-400'}`}>{g.ten}</button>
          ))}
        </div>
        <div className="grid gap-3 grid-cols-2 lg:grid-cols-4 mb-5">
          <ChiSo icon="ri-git-branch-line" mau="lam" nhan="Việc con" so={het.length} phu={`${cay.length - 1} bậc giao`} />
          <ChiSo icon="ri-shield-check-line" mau="xanh" nhan="AI Điều hành đã duyệt" so={het.filter((v) => dau(v).duyet).length} phu={`${het.filter((v) => (v.lamLai || 0) > 0).length} việc bị trả làm lại`} />
          <ChiSo icon="ri-error-warning-line" mau="cam" nhan="Cần người xem" so={het.filter((v) => dau(v).vong || v.treo || (!v.nguoiId && v.tt === 'can-lam')).length} phu={`${het.filter((v) => dau(v).vong).length} vòng bị chặn`} />
          <div className={`${the} p-4`}>
            <div className="text-xs text-gray-500">Ngân sách AI</div>
            <div className="text-lg font-semibold tabular-nums">{dung}/{tran} lượt</div>
            <div className="h-2 mt-2 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden">
              <div className={`h-full rounded-full transition-[width] duration-700 ${dung >= tran ? 'bg-red-500' : dung / tran > 0.75 ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{ width: Math.min(100, (dung / tran) * 100) + '%' }} />
            </div>
          </div>
        </div>
        <div className="overflow-x-auto pb-2">
          <div className="flex gap-4 min-w-max items-start">
            {cay.map((cot, i) => (
              <div key={i} className="w-64 shrink-0">
                <div className="text-xs font-medium uppercase tracking-wide text-gray-500 mb-2">{i === 0 ? 'Mục tiêu' : `Bậc ${i}`} · {cot.length}</div>
                <div className="grid gap-2">
                  {cot.map((v, j) => {
                    const d = dau(v), tt = TT_VIEC.find((t) => t.id === v.tt);
                    const cha = cv.find((c) => c.id === v.tuViec);
                    return (
                      <div key={v.id} className={`${the} hien p-3 hover:-translate-y-0.5 hover:shadow-md transition-all duration-200`} style={{ animationDelay: `${i * 120 + j * 40}ms` }}>
                        <div className="flex items-center gap-1.5 text-xs text-gray-500">
                          <span className={`w-2 h-2 rounded-full ${tt?.mau || 'bg-gray-300'} ${v.tt === 'dang-lam' ? 'animate-pulse' : ''}`} />{tt?.ten}
                          {v.han && <span className="ml-auto">{ngayVN(v.han)}</span>}
                        </div>
                        <div className="mt-1 text-sm font-medium text-gray-900 dark:text-gray-50 leading-snug">{v.ten}</div>
                        <div className="mt-1.5 flex items-center gap-1 text-xs">
                          <i className={laAi(v.nguoiId) ? 'ri-robot-2-line text-violet-500' : v.nguoiId ? 'ri-user-line text-sky-600' : 'ri-question-line text-gray-400'} />
                          <span className="truncate text-gray-700 dark:text-gray-300">{ten(v.nguoiId)}</span>
                        </div>
                        {cha && <div className="mt-1 text-[11px] text-gray-400 truncate">← từ {ten(cha.nguoiId)}</div>}
                        <div className="mt-2 flex flex-wrap gap-1">
                          {d.duyet && <span className="text-[11px] px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">✓ đã duyệt</span>}
                          {d.chuaDat && <span className="text-[11px] px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-700">chưa đạt</span>}
                          {(v.lamLai || 0) > 0 && <span className="text-[11px] px-1.5 py-0.5 rounded-full bg-sky-50 text-sky-700">làm lại {v.lamLai}</span>}
                          {d.vong && <span className="text-[11px] px-1.5 py-0.5 rounded-full bg-red-50 text-red-700">chặn vòng</span>}
                          {v.treo ? <span className="text-[11px] px-1.5 py-0.5 rounded-full bg-red-50 text-red-700">từng treo</span> : null}
                          {d.hetTien && <span className="text-[11px] px-1.5 py-0.5 rounded-full bg-gray-100 text-gray-600">hết ngân sách</span>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </>}
    </KhungUngDung>
  );
}
