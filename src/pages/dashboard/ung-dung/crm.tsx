import { useCallback, useEffect, useMemo, useState } from 'react';
import KhungUngDung from './KhungUngDung';
import ChuMarkdown from '../components/ChuMarkdown';
import { listChatModels, type ChatModel } from '../../../lib/chat-api';
import { hoiAI, docJson } from '../../../lib/ung-dung';
import {
  GIAI_DOAN, docHet, ghi, xoa, xoaLienHe, taoId, vnd,
  type LienHe, type CoHoi, type GhiChu, type Viec, type GiaiDoan,
} from '../../../lib/crm-db';
import { docHet as docErp, tongDon, type DonHang } from '../../../lib/erp-db';
import { the, o, nut as nutXanh, nutVien, nutNho, ChiSo, Tabs, SaoLuu, ngayVN } from './erp-ui';

/**
 * CRM mini: danh bạ, pipeline kéo thả, việc cần làm — lưu trong trình duyệt (IndexedDB).
 * AI chỉ chạy khi khách bấm nút: tóm tắt khách, gợi ý bước tiếp, soạn tin nhắn,
 * dán đoạn chat/email/danh thiếp → tạo liên hệ. Tính tiền như chat thường.
 */
type Tab = 'danh-ba' | 'pipeline' | 'viec';
/** Ảnh đại diện chữ cái đầu, màu cố định theo tên — như danh bạ HubSpot/Pipedrive, nhìn là nhận ra khách. */
const MAU_AVT = ['bg-emerald-500', 'bg-sky-500', 'bg-violet-500', 'bg-orange-500', 'bg-rose-500', 'bg-teal-500', 'bg-amber-500', 'bg-indigo-500'];
export function Avatar({ ten, lon }: { ten: string; lon?: boolean }) {
  const chu = ten.trim().split(/\s+/).slice(-2).map((w) => w[0] || '').join('').toUpperCase() || '?';
  let h = 0; for (const c of ten) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return <span aria-hidden="true" className={`${lon ? 'w-12 h-12 text-base' : 'w-9 h-9 text-xs'} ${MAU_AVT[h % MAU_AVT.length]} rounded-full grid place-items-center text-white font-semibold shrink-0`}>{chu}</span>;
}
/** Màu dải đầu cột pipeline theo giai đoạn. */
const MAU_GD: Record<GiaiDoan, string> = { moi: 'bg-gray-400', 'lien-he': 'bg-sky-500', 'bao-gia': 'bg-violet-500', 'thuong-luong': 'bg-amber-500', thang: 'bg-emerald-500', thua: 'bg-rose-500' };
type Mua = { soDon: number; tong: number; no: number; cuoi: string; ds: DonHang[] };
const gonTien = (n: number) => n >= 1e6 ? (n / 1e6).toFixed(1).replace('.0', '') + ' tr' : n >= 1e3 ? Math.round(n / 1e3) + 'k' : String(n);

const lienHeTrong = (): LienHe => ({ id: taoId(), ten: '', email: '', sdt: '', congTy: '', nhan: [], ghiChu: '', tao: Date.now(), sua: Date.now() });

/** Tìm kiểu khách hay gõ: không dấu, số điện thoại không cách. */
const boDau = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/\s+/g, '');

export default function CrmMini() {
  const [tab, setTab] = useState<Tab>('danh-ba');
  const [lh, setLh] = useState<LienHe[]>([]);
  const [ch, setCh] = useState<CoHoi[]>([]);
  const [gc, setGc] = useState<GhiChu[]>([]);
  const [vi, setVi] = useState<Viec[]>([]);
  const [chon, setChon] = useState<string>('');
  const [sua, setSua] = useState<LienHe | null>(null);
  const [tim, setTim] = useState('');
  const [models, setModels] = useState<ChatModel[]>([]);
  const [model, setModel] = useState('');
  const [ai, setAi] = useState('');
  const [dang, setDang] = useState('');
  const [loi, setLoi] = useState('');
  const [dan, setDan] = useState('');
  const [xacNhanXoa, setXacNhanXoa] = useState('');
  const [dh, setDh] = useState<DonHang[]>([]);
  const [locNhan, setLocNhan] = useState('');

  const tai = useCallback(async () => {
    const [a, b, c, d] = await Promise.all([docHet<LienHe>('lienHe'), docHet<CoHoi>('coHoi'), docHet<GhiChu>('ghiChu'), docHet<Viec>('viec')]);
    setLh(a.sort((x, y) => y.sua - x.sua)); setCh(b); setGc(c.sort((x, y) => y.tao - x.tao)); setVi(d);
    // Lịch sử mua lấy từ Đơn hàng cùng máy: CRM thấy khách đã mua gì, còn nợ bao nhiêu.
    setDh(await docErp<DonHang>('donHang').catch(() => []));
  }, []);

  useEffect(() => {
    tai().catch((e) => setLoi('Trình duyệt không cho lưu dữ liệu (chế độ ẩn danh?): ' + String(e)));
    void listChatModels().then((c) => {
      const ds = c.data.filter((m) => !m.free && !/review|embed|tts|image/i.test(m.id));
      setModels(ds);
      setModel(ds.find((m) => m.id === 'deepseek-v4-pro')?.id || ds[0]?.id || '');
    }).catch(() => {});
  }, [tai]);

  const tenLh = useMemo(() => Object.fromEntries(lh.map((x) => [x.id, x.ten])), [lh]);
  const mua = useMemo(() => {
    const m: Record<string, Mua> = {};
    for (const d of dh) {
      if (d.trangThai !== 'xong' || !d.lienHeId) continue;
      const k = (m[d.lienHeId] ||= { soDon: 0, tong: 0, no: 0, cuoi: '', ds: [] });
      const t = tongDon(d); k.soDon++; k.tong += t; k.no += Math.max(0, t - d.daThu); if (d.ngay > k.cuoi) k.cuoi = d.ngay; k.ds.push(d);
    }
    for (const k of Object.values(m)) k.ds.sort((a, b) => b.ngay.localeCompare(a.ngay) || b.tao - a.tao);
    return m;
  }, [dh]);
  const tatCaNhan = useMemo(() => [...new Set(lh.flatMap((x) => x.nhan))].sort(), [lh]);
  const loc = lh.filter((x) => (!locNhan || x.nhan.includes(locNhan)) && (!tim.trim() || boDau(`${x.ten} ${x.email} ${x.sdt} ${x.congTy} ${x.nhan.join(' ')}`).includes(boDau(tim))));
  const dangChon = lh.find((x) => x.id === chon);

  async function luuLh(x: LienHe) {
    if (!x.ten.trim()) { setLoi('Cần có tên liên hệ.'); return; }
    await ghi('lienHe', { ...x, sua: Date.now() }); setSua(null); setChon(x.id); setLoi(''); await tai();
  }

  async function chayAI(viec: string, heThong: string, noiDung: string) {
    if (!model || dang) return;
    setLoi(''); setAi(''); setDang(viec);
    try { await hoiAI(model, [{ role: 'system', content: heThong + ' Trả lời tiếng Việt, ngắn gọn.' }, { role: 'user', content: noiDung }], undefined, setAi); }
    catch (e) { setLoi(e instanceof Error ? e.message : 'Lỗi'); }
    finally { setDang(''); }
  }

  function hoSo(x: LienHe): string {
    const coHoi = ch.filter((c) => c.lienHeId === x.id).map((c) => `- ${c.ten}: ${GIAI_DOAN.find((g) => g.id === c.giaiDoan)?.ten}, ${vnd(c.giaTri)}${c.ngayChot ? ', dự kiến chốt ' + c.ngayChot : ''}`);
    const ghiChu = gc.filter((g) => g.doiTuong === x.id).slice(0, 30).map((g) => `- ${new Date(g.tao).toLocaleDateString('vi-VN')}: ${g.noiDung}`);
    const viec = vi.filter((v) => v.doiTuong === x.id && !v.xong).map((v) => `- ${v.noiDung}${v.han ? ' (hạn ' + v.han + ')' : ''}`);
    const m = mua[x.id];
    const daMua = m ? `Đã mua ${m.soDon} đơn, tổng ${vnd(m.tong)}, lần cuối ${m.cuoi}${m.no ? ', còn nợ ' + vnd(m.no) : ''}. Gần nhất: ${m.ds.slice(0, 3).map((d) => d.dong.map((l) => l.sl + ' ' + l.ten).join(', ')).join(' | ')}` : 'Chưa mua đơn nào';
    return `${daMua}\nKhách: ${x.ten}${x.congTy ? ' — ' + x.congTy : ''}\nNhãn: ${x.nhan.join(', ') || 'không'}\nGhi chú chung: ${x.ghiChu || 'không'}\n`
      + `Cơ hội:\n${coHoi.join('\n') || 'chưa có'}\nLịch sử ghi chú:\n${ghiChu.join('\n') || 'chưa có'}\nViệc đang mở:\n${viec.join('\n') || 'không'}\nHôm nay: ${new Date().toLocaleDateString('vi-VN')}`;
  }

  async function tachLienHe() {
    if (!dan.trim() || !model || dang) return;
    setLoi(''); setDang('AI đang đọc…');
    try {
      const ra = await hoiAI(model, [
        { role: 'system', content: 'Trích thông tin liên hệ từ đoạn văn (chat, email, chữ ký, danh thiếp). Chỉ trả về MỘT đối tượng JSON với khoá: ten, email, sdt, congTy, nhan (chuỗi, các nhãn cách nhau dấu phẩy), ghiChu (nhu cầu/tóm tắt 1-2 câu). Thiếu thì để chuỗi rỗng, không bịa.' },
        { role: 'user', content: dan.slice(0, 8000) },
      ]);
      const j = docJson(ra);
      if (!j || !j.ten) { setLoi('AI không tìm thấy tên liên hệ trong đoạn này.'); return; }
      setSua({ ...lienHeTrong(), ten: j.ten, email: j.email || '', sdt: j.sdt || '', congTy: j.congTy || '',
        nhan: (j.nhan || '').split(',').map((s) => s.trim()).filter(Boolean), ghiChu: j.ghiChu || '' });
      setDan('');
    } catch (e) { setLoi(e instanceof Error ? e.message : 'Lỗi'); }
    finally { setDang(''); }
  }

  async function keoTha(id: string, gd: GiaiDoan) {
    const c = ch.find((x) => x.id === id);
    if (!c || c.giaiDoan === gd) return;
    const cuoi = Math.max(0, ...ch.filter((x) => x.giaiDoan === gd).map((x) => x.thuTu)) + 1;
    await ghi('coHoi', { ...c, giaiDoan: gd, thuTu: cuoi, sua: Date.now() }); await tai();
  }

  const tongMo = ch.filter((c) => c.giaiDoan !== 'thang' && c.giaiDoan !== 'thua').reduce((s, c) => s + c.giaTri, 0);
  const tongThang = ch.filter((c) => c.giaiDoan === 'thang').reduce((s, c) => s + c.giaTri, 0);
  const viecMo = vi.filter((v) => !v.xong).sort((a, b) => (a.han || '9').localeCompare(b.han || '9'));
  const homNay = new Date().toISOString().slice(0, 10);

  return (
    <KhungUngDung duong="/dashboard/ung-dung/crm" tieuDe="CRM khách hàng" icon="ri-contacts-book-2-line"
      mo="Danh bạ khách, cơ hội bán hàng kéo thả theo giai đoạn, việc cần làm. Dữ liệu lưu ngay trên máy này, không gửi đi đâu — nhớ sao lưu. AI chỉ tốn token khi bạn bấm nút AI.">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <ChiSo icon="ri-contacts-line" mau="lam" nhan="Liên hệ" so={lh.length.toLocaleString('vi-VN')} phu={`${Object.keys(mua).length} đã mua hàng`} />
        <ChiSo icon="ri-funds-line" mau="tim" nhan="Cơ hội đang theo" so={vnd(tongMo)} phu={`${ch.filter((c) => c.giaiDoan !== 'thang' && c.giaiDoan !== 'thua').length} cơ hội`} />
        <ChiSo icon="ri-trophy-line" mau="xanh" nhan="Đã chốt" so={vnd(tongThang)} phu={ch.length ? `tỉ lệ thắng ${Math.round((ch.filter((c) => c.giaiDoan === 'thang').length / Math.max(1, ch.filter((c) => c.giaiDoan === 'thang' || c.giaiDoan === 'thua').length)) * 100)}%` : '—'} />
        <ChiSo icon="ri-task-line" mau={viecMo.some((v) => v.han && v.han < homNay) ? 'do' : 'cam'} nhan="Việc đang mở" so={viecMo.length} phu={`${viecMo.filter((v) => v.han && v.han < homNay).length} trễ hạn`} />
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-4">
        <Tabs<Tab> chon={tab} dat={setTab} ds={[
          { id: 'danh-ba', ten: 'Danh bạ', icon: 'ri-contacts-line', dem: lh.length },
          { id: 'pipeline', ten: 'Pipeline', icon: 'ri-kanban-view', dem: ch.length },
          { id: 'viec', ten: 'Việc cần làm', icon: 'ri-task-line', dem: viecMo.length },
        ]} />
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <label className="text-xs text-gray-500 dark:text-gray-400 inline-flex items-center gap-1.5">Model AI
            <select value={model} onChange={(e) => setModel(e.target.value)} className={`${o} !w-auto py-1.5`}>
              {models.map((m) => <option key={m.id} value={m.id}>{m.label || m.id}</option>)}
            </select>
          </label>
          <SaoLuu xong={() => void tai()} />
        </div>
      </div>
      <HuongDanCrm />
      {loi && <p className="mb-3 text-sm text-red-700 dark:text-red-300" role="alert">{loi}</p>}

      {tab === 'danh-ba' && (
        <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] gap-4">
          <div className="space-y-3 min-w-0">
            <div className={`${the} p-3 space-y-2`}>
              <div className="text-sm font-medium text-gray-800 dark:text-gray-100">Thêm nhanh bằng AI</div>
              <textarea value={dan} onChange={(e) => setDan(e.target.value)} rows={3} className={`${o} w-full`}
                placeholder="Dán đoạn chat Zalo, email, chữ ký hay nội dung danh thiếp…" />
              <div className="flex gap-2">
                <button type="button" className={nutXanh} disabled={!dan.trim() || !!dang} onClick={() => void tachLienHe()}>{dang === 'AI đang đọc…' ? dang : 'Tạo liên hệ'}</button>
                <button type="button" className={nutVien} onClick={() => setSua(lienHeTrong())}>Nhập tay</button>
              </div>
            </div>
            <div className="relative"><i className="ri-search-line absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input value={tim} onChange={(e) => setTim(e.target.value)} placeholder="Tìm tên, SĐT, công ty, nhãn…" className={`${o} pl-9`} /></div>
            {tatCaNhan.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {['', ...tatCaNhan].map((n) => (
                  <button key={n || 'tat-ca'} type="button" aria-pressed={locNhan === n} onClick={() => setLocNhan(n)}
                    className={`text-xs px-2.5 py-1 rounded-full border ${locNhan === n ? 'border-[#2f9e44] bg-[#2f9e44]/10 text-[#2f9e44]' : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300'}`}>{n || 'Tất cả'}</button>
                ))}
              </div>
            )}
            <ul className={`${the} divide-y divide-gray-100 dark:divide-gray-800 max-h-[560px] overflow-y-auto`}>
              {loc.length === 0 && <li className="p-4 text-sm text-gray-500 dark:text-gray-400">{lh.length ? 'Không khớp.' : 'Chưa có liên hệ nào. Dán một đoạn chat ở trên để bắt đầu.'}</li>}
              {loc.map((x) => (
                <li key={x.id}>
                  <button type="button" onClick={() => { setChon(x.id); setSua(null); setAi(''); }}
                    className={`w-full text-left px-3 py-2.5 flex items-center gap-3 ${chon === x.id ? 'bg-[#2f9e44]/10' : 'hover:bg-gray-50 dark:hover:bg-gray-800'}`}>
                    <Avatar ten={x.ten} />
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-medium text-gray-900 dark:text-gray-100 truncate">{x.ten}</span>
                      <span className="block text-xs text-gray-500 dark:text-gray-400 truncate">{[x.congTy, x.sdt].filter(Boolean).join(' · ') || x.email || '—'}</span>
                    </span>
                    {mua[x.id] && <span className="text-right shrink-0"><span className="block text-xs font-medium tabular-nums text-gray-700 dark:text-gray-200">{gonTien(mua[x.id].tong)}</span>
                      <span className={`block text-[11px] tabular-nums ${mua[x.id].no ? 'text-rose-600' : 'text-gray-400'}`}>{mua[x.id].no ? 'nợ ' + gonTien(mua[x.id].no) : mua[x.id].soDon + ' đơn'}</span></span>}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="min-w-0">
            {sua ? <FormLienHe x={sua} onLuu={luuLh} onHuy={() => setSua(null)} />
              : dangChon ? (
                <ChiTiet x={dangChon} mua={mua[dangChon.id]} ch={ch.filter((c) => c.lienHeId === dangChon.id)} gc={gc.filter((g) => g.doiTuong === dangChon.id)}
                  vi={vi.filter((v) => v.doiTuong === dangChon.id)} dang={dang} ai={ai} xacNhan={xacNhanXoa === dangChon.id}
                  onSua={() => setSua(dangChon)}
                  onXoa={async () => {
                    if (xacNhanXoa !== dangChon.id) { setXacNhanXoa(dangChon.id); return; }
                    await xoaLienHe(dangChon.id); setChon(''); setXacNhanXoa(''); setAi(''); await tai();
                  }}
                  onGhiChu={async (t) => { await ghi('ghiChu', { id: taoId(), doiTuong: dangChon.id, noiDung: t, tao: Date.now() }); await ghi('lienHe', { ...dangChon, sua: Date.now() }); await tai(); }}
                  onViec={async (t, han) => { await ghi('viec', { id: taoId(), doiTuong: dangChon.id, noiDung: t, han, xong: false, tao: Date.now() }); await tai(); }}
                  onCoHoi={async (ten, giaTri) => {
                    const cuoi = Math.max(0, ...ch.filter((c) => c.giaiDoan === 'moi').map((c) => c.thuTu)) + 1;
                    await ghi('coHoi', { id: taoId(), ten, lienHeId: dangChon.id, giaiDoan: 'moi', giaTri, ngayChot: '', thuTu: cuoi, tao: Date.now(), sua: Date.now() }); await tai();
                  }}
                  onAI={(viec) => {
                    const hs = hoSo(dangChon);
                    if (viec === 'tom-tat') void chayAI('AI đang tóm tắt…', 'Bạn là trợ lý bán hàng. Tóm tắt khách này: họ là ai, cần gì, đang ở đâu trong quá trình mua, rủi ro mất khách. Chỉ dựa vào dữ liệu.', hs);
                    if (viec === 'buoc-tiep') void chayAI('AI đang gợi ý…', 'Bạn là trưởng nhóm bán hàng. Đề xuất 3 bước tiếp theo cụ thể, có thời điểm, để chốt khách này. Chỉ dựa vào dữ liệu.', hs);
                    if (viec === 'soan-tin') void chayAI('AI đang soạn…', 'Soạn 2 phương án tin nhắn Zalo ngắn, lịch sự, tự nhiên để chăm sóc/nhắc khách này dựa trên lần trao đổi gần nhất. Không dùng emoji quá đà.', hs);
                  }} />
              ) : <div className={`${the} p-6 text-sm text-gray-500 dark:text-gray-400`}>Chọn một liên hệ để xem lịch sử, cơ hội và nhờ AI tóm tắt.</div>}
          </div>
        </div>
      )}

      {tab === 'pipeline' && (
        <div className="overflow-x-auto pb-2">
          <div className="grid grid-flow-col auto-cols-[minmax(200px,1fr)] gap-3 min-w-max lg:min-w-0">
            {GIAI_DOAN.map((g) => {
              const ds = ch.filter((c) => c.giaiDoan === g.id).sort((a, b) => a.thuTu - b.thuTu);
              return (
                <div key={g.id} className="rounded-2xl bg-gray-100/70 dark:bg-gray-800/60 p-2 min-h-[260px] border-t-4 border-transparent relative overflow-hidden"
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => { e.preventDefault(); void keoTha(e.dataTransfer.getData('text/plain'), g.id); }}>
                  <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-1 ${MAU_GD[g.id]}`} />
                  <div className="flex justify-between px-1 pt-1 pb-2 text-xs font-medium text-gray-600 dark:text-gray-300">
                    <span>{g.ten} · {ds.length}</span><span className="tabular-nums">{vnd(ds.reduce((s, c) => s + c.giaTri, 0))}</span>
                  </div>
                  <div className="space-y-2">
                    {ds.map((c) => (
                      <div key={c.id} draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', c.id)}
                        className={`${the} p-2 cursor-grab active:cursor-grabbing`}>
                        <div className="text-sm font-medium text-gray-900 dark:text-gray-100">{c.ten}</div>
                        <button type="button" className="text-xs text-[#2f9e44] hover:underline inline-flex items-center gap-1" onClick={() => { setChon(c.lienHeId); setTab('danh-ba'); }}>{tenLh[c.lienHeId] || '—'}</button>
                        <div className="flex justify-between text-xs tabular-nums text-gray-600 dark:text-gray-300"><span className="font-medium">{vnd(c.giaTri)}</span>{c.ngayChot && <span className={c.ngayChot < homNay && c.giaiDoan !== 'thang' && c.giaiDoan !== 'thua' ? 'text-rose-600' : 'text-gray-400'}>{ngayVN(c.ngayChot)}</span>}</div>
                        <select aria-label="Chuyển giai đoạn" value={c.giaiDoan} onChange={(e) => void keoTha(c.id, e.target.value as GiaiDoan)}
                          className="mt-1 w-full text-xs bg-transparent text-gray-500 dark:text-gray-400 lg:hidden">
                          {GIAI_DOAN.map((x) => <option key={x.id} value={x.id}>{x.ten}</option>)}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
          {ch.length === 0 && <p className="mt-3 text-sm text-gray-500 dark:text-gray-400">Chưa có cơ hội. Mở một liên hệ ở tab Danh bạ rồi bấm "Thêm cơ hội".</p>}
        </div>
      )}

      {tab === 'viec' && (
        <ul className={`${the} divide-y divide-gray-100 dark:divide-gray-800`}>
          {viecMo.length === 0 && <li className="p-4 text-sm text-gray-500 dark:text-gray-400">Không còn việc nào đang mở.</li>}
          {viecMo.map((v) => (
            <li key={v.id} className="flex items-center gap-3 px-3 py-2">
              <input type="checkbox" aria-label="Đánh dấu xong" onChange={async () => { await ghi('viec', { ...v, xong: true }); await tai(); }} />
              <div className="flex-1 min-w-0">
                <div className="text-sm text-gray-900 dark:text-gray-100">{v.noiDung}</div>
                <button type="button" className="text-xs text-[#2f9e44] hover:underline" onClick={() => { setChon(v.doiTuong); setTab('danh-ba'); }}>{tenLh[v.doiTuong] || '—'}</button>
              </div>
              {v.han && <span className={`text-xs tabular-nums px-2 py-0.5 rounded-full ${v.han < homNay ? 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300' : 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300'}`}>{v.han < homNay ? 'Trễ · ' : ''}{v.han}</span>}
              <button type="button" aria-label="Xoá việc" className="text-gray-400 hover:text-red-600" onClick={async () => { await xoa('viec', v.id); await tai(); }}><i className="ri-close-line" /></button>
            </li>
          ))}
        </ul>
      )}
    </KhungUngDung>
  );
}

function FormLienHe({ x, onLuu, onHuy }: { x: LienHe; onLuu: (x: LienHe) => void; onHuy: () => void }) {
  const [v, setV] = useState(x);
  useEffect(() => setV(x), [x]);
  const truong = (k: 'ten' | 'sdt' | 'email' | 'congTy', nhan: string) => (
    <label className="text-xs text-gray-500 dark:text-gray-400">{nhan}
      <input value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} className={`${o} mt-1`} />
    </label>
  );
  return (
    <div className={`${the} p-4 space-y-3`}>
      <div className="grid sm:grid-cols-2 gap-3">{truong('ten', 'Tên *')}{truong('sdt', 'Số điện thoại')}{truong('email', 'Email')}{truong('congTy', 'Công ty')}</div>
      <label className="block text-xs text-gray-500 dark:text-gray-400">Nhãn (cách nhau dấu phẩy)
        <input value={v.nhan.join(', ')} onChange={(e) => setV({ ...v, nhan: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })} className={`${o} mt-1`} />
      </label>
      <label className="block text-xs text-gray-500 dark:text-gray-400">Ghi chú chung
        <textarea value={v.ghiChu} onChange={(e) => setV({ ...v, ghiChu: e.target.value })} rows={3} className={`${o} mt-1`} />
      </label>
      <div className="flex gap-2"><button type="button" className={nutXanh} onClick={() => onLuu(v)}>Lưu</button><button type="button" className={nutVien} onClick={onHuy}>Huỷ</button></div>
    </div>
  );
}

function ChiTiet({ x, mua, ch, gc, vi, dang, ai, xacNhan, onSua, onXoa, onGhiChu, onViec, onCoHoi, onAI }: {
  x: LienHe; mua?: Mua; ch: CoHoi[]; gc: GhiChu[]; vi: Viec[]; dang: string; ai: string; xacNhan: boolean;
  onSua: () => void; onXoa: () => void; onGhiChu: (t: string) => Promise<void>; onViec: (t: string, han: string) => Promise<void>;
  onCoHoi: (ten: string, giaTri: number) => Promise<void>; onAI: (v: 'tom-tat' | 'buoc-tiep' | 'soan-tin') => void;
}) {
  const [ghiChu, setGhiChu] = useState('');
  const [viec, setViec] = useState('');
  const [han, setHan] = useState('');
  const [coHoi, setCoHoi] = useState('');
  const [giaTri, setGiaTri] = useState('');
  return (
    <div className="space-y-3">
      <div className={`${the} p-4`}>
        <div className="flex flex-wrap items-start gap-3">
          <Avatar ten={x.ten} lon />
          <div className="flex-1 min-w-0 basis-48">
            <div className="text-lg font-semibold text-gray-900 dark:text-gray-100">{x.ten}</div>
            <div className="text-sm text-gray-600 dark:text-gray-300">{[x.congTy, x.sdt, x.email].filter(Boolean).join(' · ')}</div>
            {x.nhan.length > 0 && <div className="flex flex-wrap gap-1 mt-1">{x.nhan.map((n) => <span key={n} className="text-xs px-2 py-0.5 rounded-full bg-[#2f9e44]/10 text-[#2f9e44]">{n}</span>)}</div>}
            {x.ghiChu && <p className="text-sm text-gray-700 dark:text-gray-200 mt-2 whitespace-pre-wrap">{x.ghiChu}</p>}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {x.sdt && <a href={'tel:' + x.sdt.replace(/\s/g, '')} className={nutNho}><i className="ri-phone-line mr-1" />Gọi</a>}
            {x.sdt && <a href={'https://zalo.me/' + x.sdt.replace(/\D/g, '')} target="_blank" rel="noreferrer" className={nutNho}><i className="ri-chat-1-line mr-1" />Zalo</a>}
            <button type="button" className={nutNho} onClick={onSua}><i className="ri-edit-line mr-1" />Sửa</button>
          <button type="button" className={`${nutNho} ${xacNhan ? '!border-red-400 !text-red-600 dark:!text-red-300' : ''}`} onClick={onXoa}>{xacNhan ? 'Bấm lần nữa để xoá' : 'Xoá'}</button>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2 mt-3 text-center">
          {[['Đã mua', mua ? vnd(mua.tong) : '0 đ'], ['Số đơn', String(mua?.soDon || 0)], ['Còn nợ', mua?.no ? vnd(mua.no) : '0 đ']].map(([k, v]) => (
            <div key={k} className="rounded-xl bg-gray-50 dark:bg-gray-800/70 py-2"><div className="text-[11px] text-gray-500">{k}</div><div className={`text-sm font-semibold tabular-nums ${k === 'Còn nợ' && mua?.no ? 'text-rose-600' : 'text-gray-900 dark:text-gray-100'}`}>{v}</div></div>
          ))}
        </div>
        <div className="flex flex-wrap gap-2 mt-3">
          <button type="button" className={nutVien} disabled={!!dang} onClick={() => onAI('tom-tat')}><i className="ri-sparkling-line mr-1" />Tóm tắt khách</button>
          <button type="button" className={nutVien} disabled={!!dang} onClick={() => onAI('buoc-tiep')}><i className="ri-route-line mr-1" />Bước tiếp theo</button>
          <button type="button" className={nutVien} disabled={!!dang} onClick={() => onAI('soan-tin')}><i className="ri-chat-3-line mr-1" />Soạn tin nhắn</button>
          {dang && <span className="text-sm text-gray-500 dark:text-gray-400 self-center">{dang}</span>}
        </div>
        {ai && <div className="mt-3 rounded-xl bg-gray-50 dark:bg-gray-800 p-3 text-sm text-gray-800 dark:text-gray-100"><ChuMarkdown chu={ai} /></div>}
      </div>

      <div className={`${the} p-4`}>
        <div className="text-sm font-medium text-gray-800 dark:text-gray-100 mb-2">Lịch sử mua</div>
        {!mua ? <p className="text-sm text-gray-500">Chưa có đơn. Bán cho khách ở trang Đơn hàng, chọn đúng khách này là đơn hiện ở đây.</p> : (
          <ul className="divide-y divide-gray-100 dark:divide-gray-800 max-h-56 overflow-y-auto">
            {mua.ds.slice(0, 20).map((d) => (
              <li key={d.id} className="py-1.5 flex items-center gap-2 text-sm">
                <span className="text-xs text-gray-400 tabular-nums w-20 shrink-0">{ngayVN(d.ngay)}</span>
                <span className="flex-1 min-w-0 truncate text-gray-700 dark:text-gray-200">{d.dong.map((l) => `${l.sl} ${l.ten}`).join(', ')}</span>
                <span className="tabular-nums text-gray-900 dark:text-gray-100">{vnd(tongDon(d))}</span>
                {tongDon(d) > d.daThu && <span className="text-[10px] px-1.5 rounded bg-rose-500/10 text-rose-600">nợ</span>}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className={`${the} p-4 space-y-2`}>
        <div className="text-sm font-medium text-gray-800 dark:text-gray-100">Cơ hội</div>
        {ch.map((c) => <div key={c.id} className="text-sm flex justify-between text-gray-700 dark:text-gray-200"><span>{c.ten}</span><span className="tabular-nums">{vnd(c.giaTri)} · {GIAI_DOAN.find((g) => g.id === c.giaiDoan)?.ten}</span></div>)}
        <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (coHoi.trim()) void onCoHoi(coHoi.trim(), Number(giaTri.replace(/\D/g, '')) || 0).then(() => { setCoHoi(''); setGiaTri(''); }); }}>
          <input value={coHoi} onChange={(e) => setCoHoi(e.target.value)} placeholder="Tên cơ hội (vd: Gói website)" className={`${o} !w-auto flex-1 min-w-[160px]`} />
          <input value={giaTri} onChange={(e) => setGiaTri(e.target.value)} inputMode="numeric" placeholder="Giá trị (đ)" className={`${o} !w-32`} />
          <button className={nutVien} disabled={!coHoi.trim()}>Thêm cơ hội</button>
        </form>
      </div>

      <div className={`${the} p-4 space-y-2`}>
        <div className="text-sm font-medium text-gray-800 dark:text-gray-100">Việc cần làm</div>
        {vi.map((v) => <div key={v.id} className={`text-sm ${v.xong ? 'line-through text-gray-400' : 'text-gray-700 dark:text-gray-200'}`}>{v.noiDung}{v.han ? ` — ${v.han}` : ''}</div>)}
        <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (viec.trim()) void onViec(viec.trim(), han).then(() => { setViec(''); setHan(''); }); }}>
          <input value={viec} onChange={(e) => setViec(e.target.value)} placeholder="Gọi lại báo giá…" className={`${o} !w-auto flex-1 min-w-[160px]`} />
          <input type="date" value={han} onChange={(e) => setHan(e.target.value)} className={`${o} !w-auto`} aria-label="Hạn" />
          <button className={nutVien} disabled={!viec.trim()}>Thêm việc</button>
        </form>
      </div>

      <div className={`${the} p-4 space-y-2`}>
        <div className="text-sm font-medium text-gray-800 dark:text-gray-100">Ghi chú trao đổi</div>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (ghiChu.trim()) void onGhiChu(ghiChu.trim()).then(() => setGhiChu('')); }}>
          <input value={ghiChu} onChange={(e) => setGhiChu(e.target.value)} placeholder="Khách hỏi giá gói năm, hẹn tuần sau…" className={`${o} !w-auto flex-1`} />
          <button className={nutVien} disabled={!ghiChu.trim()}>Ghi</button>
        </form>
        <ul className="space-y-1 max-h-64 overflow-y-auto">
          {gc.map((g) => <li key={g.id} className="text-sm text-gray-700 dark:text-gray-200"><span className="text-xs text-gray-400 tabular-nums mr-2">{new Date(g.tao).toLocaleDateString('vi-VN')}</span>{g.noiDung}</li>)}
        </ul>
      </div>
    </div>
  );
}

const HD: { ten: string; buoc: string[] }[] = [
  { ten: 'Bắt đầu trong 1 phút', buoc: [
    'Tab Danh bạ → điền tên, SĐT, công ty → Lưu. Gắn nhãn (sỉ, B2B, thân thiết…) để lọc nhanh.',
    'Bấm vào một khách để thêm ghi chú cuộc gọi và việc cần làm có hạn.',
    'Có đoạn chat Zalo, email, chữ ký hay danh thiếp? Dán vào ô bên dưới, AI tự điền tên, SĐT, công ty.',
  ] },
  { ten: 'Theo dõi đơn đang chốt', buoc: [
    'Tab Pipeline → tạo cơ hội (tên đơn, giá trị, ngày dự kiến chốt) gắn với khách.',
    'Kéo thẻ qua các cột Mới → Đã liên hệ → Báo giá → Thương lượng → Chốt được/Mất.',
    'Ô "Đang theo" và "Đã chốt" ở trên tự cộng tiền.',
  ] },
  { ten: 'Chuyển sang máy khác / gửi cho nhân viên', buoc: [
    'Máy cũ bấm "Sao lưu" → được tệp ban-hang-sao-luu-ngày.json (gồm CRM, hàng hoá, đơn, thu chi).',
    'Gửi tệp qua Zalo/USB, máy mới mở CRM → bấm "Nhập" → chọn tệp. Dữ liệu đang có ở máy mới được giữ nguyên.',
    'Mỗi máy là một bản riêng: sửa ở máy này không tự sang máy kia, cần sao lưu – nhập lại.',
  ] },
  { ten: 'Giữ dữ liệu an toàn', buoc: [
    'Dữ liệu chỉ nằm trong trình duyệt này, không lên máy chủ nào — xoá dữ liệu duyệt web hoặc đổi trình duyệt là mất. Bấm "Sao lưu" mỗi tuần.',
    'Tệp sao lưu (.json) nhập lại bằng nút "Nhập", không xoá dữ liệu đang có.',
    'Nút AI (gợi ý bước tiếp, soạn tin nhắn) mới tốn credit; mọi thao tác khác miễn phí.',
  ] },
];

function HuongDanCrm() {
  return (
    <details className="mb-4 rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 p-4 text-sm text-gray-700 dark:text-gray-200">
      <summary className="cursor-pointer font-medium text-[#2f9e44]">Hướng dẫn dùng CRM (đọc 2 phút)</summary>
      <div className="grid md:grid-cols-2 gap-4 mt-3">
        {HD.map((x) => (
          <div key={x.ten}>
            <div className="font-medium text-gray-900 dark:text-gray-100 mb-1">{x.ten}</div>
            <ol className="list-decimal pl-5 space-y-1">{x.buoc.map((b) => <li key={b}>{b}</li>)}</ol>
          </div>
        ))}
      </div>
    </details>
  );
}
