import { useCallback, useEffect, useMemo, useState } from 'react';
import KhungUngDung from './KhungUngDung';
import ChuMarkdown from '../components/ChuMarkdown';
import { listChatModels, type ChatModel } from '../../../lib/chat-api';
import { hoiAI } from '../../../lib/ung-dung';
import { ghi as ghiErp, taoId, homNay, vnd, type ThuChi } from '../../../lib/erp-db';
import {
  docHet, ghi, xoa, TT_CONG, ngayTrongThang, laChuNhat, congChuan, tinhLuong,
  type NhanVien, type ChamCong, type DongLuong, type TrangThaiCong,
} from '../../../lib/nhan-su-db';
import { o, the, nut, nutVien, nutNho, nhan, ChiSo, Tabs, Trong, Bang, Hop, boDau } from './erp-ui';

/**
 * Nhân sự kiểu Lark/Base HR rút gọn: hồ sơ nhân viên, lưới chấm công theo tháng (bấm ô để đổi trạng thái),
 * bảng lương tự tính từ công, trả lương ghi luôn phiếu chi 'Lương' vào Thu chi.
 */
type Tab = 'nv' | 'cong' | 'luong' | 'ai';
const VONG: TrangThaiCong[] = ['di', 'muon', 'nua', 'phep', 'vang'];
const thangNay = () => homNay().slice(0, 7);
const nvMoi = (): NhanVien => ({ id: taoId(), ma: '', ten: '', sdt: '', chucVu: '', phongBan: '', ngayVao: homNay(), kieuLuong: 'thang', luong: 0, phuCap: 0, baoHiem: 0, nghi: false, ghiChu: '', tao: 0 });

export default function NhanSuTrang() {
  const [tab, setTab] = useState<Tab>('nv');
  const [nv, setNv] = useState<NhanVien[]>([]);
  const [cc, setCc] = useState<ChamCong[]>([]);
  const [bl, setBl] = useState<DongLuong[]>([]);
  const [thang, setThang] = useState(thangNay());
  const [sua, setSua] = useState<NhanVien | null>(null);
  const [tim, setTim] = useState('');
  const [bao, setBao] = useState('');
  const [models, setModels] = useState<ChatModel[]>([]);
  const [model, setModel] = useState('');
  const [hoi, setHoi] = useState('');
  const [ai, setAi] = useState('');
  const [dang, setDang] = useState(false);

  const tai = useCallback(async () => {
    const [a, b, c] = await Promise.all([docHet<NhanVien>('nhanVien'), docHet<ChamCong>('chamCong'), docHet<DongLuong>('bangLuong')]);
    setNv(a.sort((x, y) => x.tao - y.tao)); setCc(b); setBl(c);
  }, []);
  useEffect(() => {
    tai().catch((e) => setBao('Trình duyệt không cho lưu dữ liệu (chế độ ẩn danh?): ' + String(e)));
    void listChatModels().then((c) => {
      const ds = c.data.filter((m) => !m.free && !/review|embed|tts|image/i.test(m.id));
      setModels(ds); setModel(ds.find((m) => m.id === 'deepseek-v4-pro')?.id || ds[0]?.id || '');
    }).catch(() => {});
  }, [tai]);

  const dangLam = nv.filter((x) => !x.nghi);
  const ngay = ngayTrongThang(thang);
  const oCong = useMemo(() => new Map(cc.map((c) => [c.id, c])), [cc]);
  const homNayDi = cc.filter((c) => c.ngay === homNay() && TT_CONG[c.tt].cong > 0).length;
  const luongThang = dangLam.map((x) => bl.find((b) => b.id === `${thang}|${x.id}`) ?? tinhLuong(x, thang, cc));
  const quyLuong = luongThang.reduce((s, x) => s + x.thucLinh, 0);

  async function luuNv(x: NhanVien) {
    if (!x.ten.trim()) { setBao('Cần có tên nhân viên.'); return; }
    await ghi('nhanVien', { ...x, ma: x.ma || 'NV' + String(nv.length + 1).padStart(3, '0'), tao: x.tao || Date.now() });
    setSua(null); setBao('Đã lưu ' + x.ten + '.'); await tai();
  }

  /** Bấm ô: trống → Đi làm → Muộn → Nửa ngày → Phép → Vắng → trống. */
  async function bamO(nvId: string, d: string) {
    const id = `${nvId}|${d}`, cu = oCong.get(id);
    const i = cu ? VONG.indexOf(cu.tt) + 1 : 0;
    if (cu && i >= VONG.length) await xoa('chamCong', id);
    else await ghi('chamCong', { id, nvId, ngay: d, tt: VONG[i], gio: 0, tangCa: cu?.tangCa || 0 });
    await tai();
  }
  async function chamCaNgay(d: string) {
    for (const x of dangLam) if (!oCong.has(`${x.id}|${d}`)) await ghi('chamCong', { id: `${x.id}|${d}`, nvId: x.id, ngay: d, tt: 'di', gio: 0, tangCa: 0 });
    setBao(`Đã chấm "Đi làm" cho ${dangLam.length} người ngày ${d.slice(8)}/${d.slice(5, 7)}.`); await tai();
  }
  async function datTangCa(nvId: string, gio: number) {
    // Tăng ca gom vào ô ngày đầu có công của tháng để không phải nhập theo từng ngày.
    const cua = cc.filter((c) => c.nvId === nvId && c.ngay.startsWith(thang));
    for (const c of cua) if (c.tangCa) await ghi('chamCong', { ...c, tangCa: 0 });
    const goc = cua.find((c) => TT_CONG[c.tt].cong > 0);
    if (!goc) { setBao('Chấm ít nhất một ngày công trước khi nhập tăng ca.'); return; }
    await ghi('chamCong', { ...goc, tangCa: gio }); await tai();
  }

  async function chotDong(d: DongLuong, thuong: number, khauTru: number) {
    const x = nv.find((n) => n.id === d.nvId); if (!x || d.daTra) return;
    await ghi('bangLuong', { ...tinhLuong(x, thang, cc, thuong, khauTru), thuChiId: d.thuChiId }); await tai();
  }
  async function traLuong(d: DongLuong) {
    if (d.daTra || d.thucLinh <= 0) return;
    const tcId = taoId();
    await ghiErp('thuChi', { id: tcId, ngay: homNay(), loai: 'chi', soTien: d.thucLinh, hangMuc: 'Lương', ghiChu: `Lương ${thang.slice(5)}/${thang.slice(0, 4)} · ${d.ten}`, tao: Date.now() } satisfies ThuChi);
    await ghi('bangLuong', { ...d, daTra: true, thuChiId: tcId });
    setBao(`Đã trả ${vnd(d.thucLinh)} cho ${d.ten} và ghi phiếu chi Lương.`); await tai();
  }

  async function hoiAiNs(cau: string) {
    if (!model || dang || !cau.trim()) return;
    const tomTat = luongThang.map((d) => `- ${d.ten} (${nv.find((n) => n.id === d.nvId)?.chucVu || 'NV'}): ${d.cong}/${d.congChuan} công, tăng ca ${d.tangCa}h, thực lĩnh ${vnd(d.thucLinh)}${d.daTra ? ' (đã trả)' : ''}`).join('\n');
    const vang = dangLam.map((x) => `${x.ten}: vắng ${cc.filter((c) => c.nvId === x.id && c.ngay.startsWith(thang) && c.tt === 'vang').length}, muộn ${cc.filter((c) => c.nvId === x.id && c.ngay.startsWith(thang) && c.tt === 'muon').length}`).join('; ');
    setDang(true); setAi(''); setBao('');
    try {
      await hoiAI(model, [
        { role: 'system', content: 'Bạn là trưởng phòng nhân sự cho doanh nghiệp nhỏ ở Việt Nam. Dựa trên số liệu được cung cấp; không bịa số. Viết được quy chế, mô tả công việc, tin tuyển dụng, đánh giá chuyên cần. Trả lời tiếng Việt, ngắn gọn, dùng markdown.' },
        { role: 'user', content: `Tháng ${thang}, ${dangLam.length} nhân viên đang làm.\nBảng lương:\n${tomTat || '(chưa có)'}\nChuyên cần: ${vang || '(chưa có)'}\n\nYêu cầu: ${cau}` },
      ], undefined, setAi);
    } catch (e) { setBao(e instanceof Error ? e.message : 'Lỗi'); } finally { setDang(false); }
  }

  const loc = nv.filter((x) => !tim.trim() || boDau(`${x.ma} ${x.ten} ${x.sdt} ${x.chucVu} ${x.phongBan}`).includes(boDau(tim)));

  return (
    <KhungUngDung duong="/dashboard/ung-dung/nhan-su" tieuDe="Nhân sự & lương" icon="ri-team-line"
      mo="Hồ sơ nhân viên, chấm công theo tháng, bảng lương tự tính và trả lương ghi thẳng vào Thu chi. Dữ liệu lưu trên máy bạn.">
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4 mb-5">
        <ChiSo icon="ri-team-line" mau="lam" nhan="Đang làm" so={String(dangLam.length)} phu={`${nv.length - dangLam.length} đã nghỉ`} />
        <ChiSo icon="ri-calendar-check-line" mau="xanh" nhan="Đi làm hôm nay" so={String(homNayDi)} phu={`/${dangLam.length} người`} />
        <ChiSo icon="ri-time-line" mau="tim" nhan="Công chuẩn tháng" so={String(congChuan(thang))} phu="trừ Chủ nhật" />
        <ChiSo icon="ri-money-dollar-circle-line" mau="cam" nhan={`Quỹ lương ${thang.slice(5)}/${thang.slice(0, 4)}`} so={vnd(quyLuong)} phu={`đã trả ${luongThang.filter((d) => d.daTra).length}/${luongThang.length}`} />
      </div>

      <Tabs<Tab> ds={[
        { id: 'nv', ten: 'Nhân viên', icon: 'ri-user-3-line', dem: dangLam.length },
        { id: 'cong', ten: 'Chấm công', icon: 'ri-calendar-check-line' },
        { id: 'luong', ten: 'Bảng lương', icon: 'ri-money-dollar-box-line' },
        { id: 'ai', ten: 'Trợ lý HR', icon: 'ri-sparkling-2-line' },
      ]} chon={tab} dat={setTab} />

      {bao && <p className="mb-3 text-sm text-gray-600 dark:text-gray-300">{bao}</p>}

      {tab !== 'nv' && tab !== 'ai' && (
        <div className="flex items-center gap-2 mb-3">
          <span className={nhan}>Tháng</span>
          <input type="month" className={o + ' max-w-[11rem]'} value={thang} onChange={(e) => e.target.value && setThang(e.target.value)} />
        </div>
      )}

      {tab === 'nv' && (
        <div className={the + ' p-4'}>
          <div className="flex flex-wrap gap-2 mb-3">
            <input className={o + ' flex-1 min-w-[12rem]'} placeholder="Tìm tên, mã, chức vụ, phòng ban…" value={tim} onChange={(e) => setTim(e.target.value)} />
            <button className={nut} onClick={() => setSua(nvMoi())}><i className="ri-add-line" /> Thêm nhân viên</button>
          </div>
          {loc.length === 0 ? <Trong icon="ri-team-line" tieuDe="Chưa có dữ liệu" mo="Chưa có nhân viên. Thêm người đầu tiên để bắt đầu chấm công." /> : (
            <Bang dau={['Mã', 'Họ tên', 'Chức vụ', 'Phòng ban', 'Ngày vào', ['Lương', 'phai'], '']}>
              {loc.map((x) => (
                <tr key={x.id} className={'border-t border-gray-100 dark:border-gray-800 ' + (x.nghi ? 'opacity-50' : '')}>
                  <td className="py-2 pr-3 font-mono text-xs">{x.ma}</td>
                  <td className="py-2 pr-3 font-medium">{x.ten}{x.nghi && <span className="ml-2 text-xs text-rose-500">đã nghỉ</span>}<div className="text-xs text-gray-500">{x.sdt}</div></td>
                  <td className="py-2 pr-3">{x.chucVu}</td>
                  <td className="py-2 pr-3">{x.phongBan}</td>
                  <td className="py-2 pr-3 tabular-nums">{x.ngayVao}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{vnd(x.luong)}<span className="text-xs text-gray-500">/{x.kieuLuong === 'thang' ? 'tháng' : x.kieuLuong === 'ngay' ? 'ngày' : 'giờ'}</span></td>
                  <td className="py-2 text-right"><button className={nutNho} onClick={() => setSua(x)}>Sửa</button></td>
                </tr>
              ))}
            </Bang>
          )}
        </div>
      )}

      {tab === 'cong' && (
        <div className={the + ' p-4'}>
          <div className="flex flex-wrap gap-2 mb-3 text-xs">
            {VONG.map((t) => <span key={t} className={'px-2 py-1 rounded ' + TT_CONG[t].mau}>{TT_CONG[t].ky} {TT_CONG[t].ten}</span>)}
            <span className="text-gray-500 self-center">Bấm ô để đổi trạng thái · bấm số ngày để chấm cả công ty</span>
          </div>
          {dangLam.length === 0 ? <Trong icon="ri-calendar-line" tieuDe="Chưa có dữ liệu" mo="Thêm nhân viên ở tab Nhân viên trước." /> : (
            <div className="overflow-x-auto">
              <table className="text-xs border-collapse">
                <thead><tr>
                  <th className="sticky left-0 bg-white dark:bg-gray-900 text-left pr-3 py-1 min-w-[9rem]">Nhân viên</th>
                  {ngay.map((d) => <th key={d} className={'w-7 py-1 ' + (laChuNhat(d) ? 'text-rose-500' : '')}><button className="hover:underline" title="Chấm Đi làm cho tất cả" onClick={() => chamCaNgay(d)}>{Number(d.slice(8))}</button></th>)}
                  <th className="px-2">Công</th><th className="px-2">Tăng ca (h)</th>
                </tr></thead>
                <tbody>
                  {dangLam.map((x) => {
                    const t = tinhLuong(x, thang, cc);
                    return (
                      <tr key={x.id} className="border-t border-gray-100 dark:border-gray-800">
                        <td className="sticky left-0 bg-white dark:bg-gray-900 pr-3 py-1 font-medium whitespace-nowrap">{x.ten}</td>
                        {ngay.map((d) => {
                          const c = oCong.get(`${x.id}|${d}`);
                          return <td key={d} className="p-0.5"><button aria-label={`${x.ten} ngày ${d}`} onClick={() => bamO(x.id, d)}
                            className={'w-6 h-6 rounded text-[11px] font-semibold ' + (c ? TT_CONG[c.tt].mau : laChuNhat(d) ? 'bg-gray-100 dark:bg-gray-800' : 'bg-gray-50 dark:bg-gray-800/50 hover:bg-gray-200 dark:hover:bg-gray-700')}>{c ? TT_CONG[c.tt].ky : ''}</button></td>;
                        })}
                        <td className="px-2 text-center tabular-nums font-semibold">{t.cong}</td>
                        <td className="px-2"><input type="number" min={0} className={o + ' !w-16 !py-1'} defaultValue={t.tangCa || ''} key={thang + x.id + t.tangCa} onBlur={(e) => { const g = Number(e.target.value) || 0; if (g !== t.tangCa) void datTangCa(x.id, g); }} /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'luong' && (
        <div className={the + ' p-4'}>
          <p className="text-xs text-gray-500 mb-3">Thực lĩnh = lương theo công (+ tăng ca 150%) + phụ cấp + thưởng − khấu trừ − bảo hiểm. Nhập thưởng/khấu trừ rồi “Chốt”; “Trả” ghi phiếu chi Lương vào Thu chi.</p>
          {luongThang.length === 0 ? <Trong icon="ri-money-dollar-box-line" tieuDe="Chưa có dữ liệu" mo="Chưa có nhân viên." /> : (
            <Bang dau={['Nhân viên', ['Công', 'phai'], ['Theo công', 'phai'], ['Phụ cấp', 'phai'], ['Thưởng', 'phai'], ['Khấu trừ', 'phai'], ['BH', 'phai'], ['Thực lĩnh', 'phai'], '']}>
              {luongThang.map((d) => <DongBang key={d.id + d.thucLinh + d.daTra} d={d} chot={chotDong} tra={traLuong} />)}
              <tr className="border-t-2 border-gray-200 dark:border-gray-700 font-semibold"><td className="py-2" colSpan={7}>Tổng</td><td className="py-2 text-right tabular-nums">{vnd(quyLuong)}</td><td /></tr>
            </Bang>
          )}
        </div>
      )}

      {tab === 'ai' && (
        <div className={the + ' p-4 grid gap-3'}>
          <div className="flex flex-wrap gap-2">
            <select className={o + ' max-w-[16rem]'} value={model} onChange={(e) => setModel(e.target.value)}>{models.map((m) => <option key={m.id} value={m.id}>{m.id}</option>)}</select>
            <span className="text-xs text-gray-500 self-center">Gọi qua API RevidAPI bằng key của bạn · trừ credit theo model</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {['Nhận xét chuyên cần tháng này, ai cần nhắc nhở', 'Viết quy chế chấm công và đi muộn cho công ty', 'Viết tin tuyển nhân viên bán hàng', 'Đề xuất cơ cấu thưởng KPI cho đội bán hàng'].map((g) => (
              <button key={g} className={nutVien} disabled={dang} onClick={() => { setHoi(g); void hoiAiNs(g); }}>{g}</button>
            ))}
          </div>
          <textarea className={o} rows={3} placeholder="Hỏi trợ lý nhân sự…" value={hoi} onChange={(e) => setHoi(e.target.value)} />
          <div><button className={nut} disabled={dang || !model} onClick={() => hoiAiNs(hoi)}>{dang ? 'Đang viết…' : 'Hỏi AI'}</button></div>
          {ai && <div className="rounded-xl bg-gray-50 dark:bg-gray-800 p-3 text-sm text-gray-800 dark:text-gray-100"><ChuMarkdown chu={ai} /></div>}
        </div>
      )}

      <Hop mo={!!sua} dong={() => setSua(null)} tieuDe={sua?.tao ? 'Sửa nhân viên' : 'Thêm nhân viên'}>
        {sua && (
          <div className="grid gap-3 sm:grid-cols-2">
            {([['ten', 'Họ tên'], ['sdt', 'Điện thoại'], ['chucVu', 'Chức vụ'], ['phongBan', 'Phòng ban']] as const).map(([k, t]) => (
              <label key={k} className="grid gap-1"><span className={nhan}>{t}</span><input className={o} value={sua[k]} onChange={(e) => setSua({ ...sua, [k]: e.target.value })} /></label>
            ))}
            <label className="grid gap-1"><span className={nhan}>Ngày vào làm</span><input type="date" className={o} value={sua.ngayVao} onChange={(e) => setSua({ ...sua, ngayVao: e.target.value })} /></label>
            <label className="grid gap-1"><span className={nhan}>Kiểu lương</span>
              <select className={o} value={sua.kieuLuong} onChange={(e) => setSua({ ...sua, kieuLuong: e.target.value as NhanVien['kieuLuong'] })}>
                <option value="thang">Theo tháng</option><option value="ngay">Theo ngày công</option><option value="gio">Theo giờ</option>
              </select></label>
            {([['luong', 'Mức lương'], ['phuCap', 'Phụ cấp / tháng'], ['baoHiem', 'Bảo hiểm trừ / tháng']] as const).map(([k, t]) => (
              <label key={k} className="grid gap-1"><span className={nhan}>{t}</span><input type="number" min={0} className={o} value={sua[k] || ''} onChange={(e) => setSua({ ...sua, [k]: Number(e.target.value) || 0 })} /></label>
            ))}
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={sua.nghi} onChange={(e) => setSua({ ...sua, nghi: e.target.checked })} /> Đã nghỉ việc</label>
            <label className="grid gap-1 sm:col-span-2"><span className={nhan}>Ghi chú</span><textarea className={o} rows={2} value={sua.ghiChu} onChange={(e) => setSua({ ...sua, ghiChu: e.target.value })} /></label>
            <div className="sm:col-span-2 flex justify-between gap-2">
              {sua.tao ? <button className={nutVien} onClick={async () => { await xoa('nhanVien', sua.id); setSua(null); await tai(); }}>Xoá</button> : <span />}
              <button className={nut} onClick={() => luuNv(sua)}>Lưu</button>
            </div>
          </div>
        )}
      </Hop>
    </KhungUngDung>
  );
}

function DongBang({ d, chot, tra }: { d: DongLuong; chot: (d: DongLuong, th: number, kt: number) => void; tra: (d: DongLuong) => void }) {
  const [th, setTh] = useState(d.thuong);
  const [kt, setKt] = useState(d.khauTru);
  const doi = th !== d.thuong || kt !== d.khauTru;
  return (
    <tr className="border-t border-gray-100 dark:border-gray-800">
      <td className="py-2 pr-3 font-medium">{d.ten}</td>
      <td className="py-2 pr-3 text-right tabular-nums">{d.cong}/{d.congChuan}{d.tangCa ? <div className="text-xs text-gray-500">+{d.tangCa}h TC</div> : null}</td>
      <td className="py-2 pr-3 text-right tabular-nums">{vnd(d.luongCong)}</td>
      <td className="py-2 pr-3 text-right tabular-nums">{vnd(d.phuCap)}</td>
      <td className="py-2 pr-1"><input type="number" min={0} disabled={d.daTra} className={o + ' !w-28 !py-1 text-right'} value={th || ''} onChange={(e) => setTh(Number(e.target.value) || 0)} /></td>
      <td className="py-2 pr-1"><input type="number" min={0} disabled={d.daTra} className={o + ' !w-28 !py-1 text-right'} value={kt || ''} onChange={(e) => setKt(Number(e.target.value) || 0)} /></td>
      <td className="py-2 pr-3 text-right tabular-nums">{vnd(d.baoHiem)}</td>
      <td className="py-2 pr-3 text-right tabular-nums font-semibold">{vnd(d.thucLinh)}</td>
      <td className="py-2 text-right whitespace-nowrap">
        {d.daTra ? <span className="text-xs text-emerald-600">Đã trả</span> : doi
          ? <button className={nutNho} onClick={() => chot(d, th, kt)}>Chốt</button>
          : <button className={nutNho} onClick={() => tra(d)}>Trả</button>}
      </td>
    </tr>
  );
}
