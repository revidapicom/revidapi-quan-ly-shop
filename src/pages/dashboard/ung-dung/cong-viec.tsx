import { useCallback, useEffect, useState } from 'react';
import KhungUngDung from './KhungUngDung';
import { taoId, homNay } from '../../../lib/erp-db';
import { docHet as docNs, type NhanVien } from '../../../lib/nhan-su-db';
import { docHet, ghi, xoa, docMang, TT_VIEC, TEN_UU_TIEN, type DuAn, type CongViec, type TrangThaiViec } from '../../../lib/van-hanh-db';
import { o, the, nut, nutVien, nutNho, nhan, ChiSo, Tabs, Trong, Hop, boDau, ngayVN } from './erp-ui';
import { useAI, HopAI } from './ai-van-hanh';

/**
 * Công việc kiểu Lark Tasks / Trello: bảng 4 cột kéo thả, lọc theo dự án và người làm,
 * AI chia mục tiêu thành việc cụ thể rồi tạo thẳng vào bảng.
 */
type Tab = 'bang' | 'cua-toi' | 'ai';
const MAU_DA = ['#2f9e44', '#2563eb', '#db2777', '#ea580c', '#7c3aed', '#0891b2'];
const viecMoi = (duAnId: string, tt: TrangThaiViec = 'can-lam'): CongViec => ({ id: taoId(), duAnId, ten: '', moTa: '', nguoiId: '', han: '', uuTien: 'vua', tt, tao: 0 });

export default function CongViecTrang() {
  const [tab, setTab] = useState<Tab>('bang');
  const [da, setDa] = useState<DuAn[]>([]);
  const [cv, setCv] = useState<CongViec[]>([]);
  const [nv, setNv] = useState<NhanVien[]>([]);
  const [locDa, setLocDa] = useState('');
  const [locNguoi, setLocNguoi] = useState('');
  const [tim, setTim] = useState('');
  const [sua, setSua] = useState<CongViec | null>(null);
  const [daMoi, setDaMoi] = useState('');
  const [keo, setKeo] = useState('');
  const [bao, setBao] = useState('');
  const ai = useAI();

  const tai = useCallback(async () => {
    const [a, b, c] = await Promise.all([docHet<DuAn>('duAn'), docHet<CongViec>('congViec'), docNs<NhanVien>('nhanVien')]);
    setDa(a.sort((x, y) => x.tao - y.tao)); setCv(b.sort((x, y) => x.tao - y.tao)); setNv(c.filter((x) => !x.nghi));
  }, []);
  useEffect(() => { tai().catch((e) => setBao('Không mở được dữ liệu trình duyệt: ' + String(e))); }, [tai]);

  const tenNguoi = (id: string) => nv.find((x) => x.id === id)?.ten || '';
  const duAn = (id: string) => da.find((x) => x.id === id);
  const loc = cv.filter((x) => (!locDa || x.duAnId === locDa) && (!locNguoi || x.nguoiId === locNguoi)
    && (!tim.trim() || boDau(x.ten + ' ' + x.moTa).includes(boDau(tim))));
  const qua = (x: CongViec) => x.tt !== 'xong' && !!x.han && x.han < homNay();
  const quaHan = cv.filter(qua).length;

  async function luu(x: CongViec) {
    if (!x.ten.trim()) { setBao('Cần có tên việc.'); return; }
    await ghi('congViec', { ...x, tao: x.tao || Date.now(), xong: x.tt === 'xong' ? x.xong || Date.now() : undefined });
    setSua(null); setBao(''); await tai();
  }
  async function doiTT(id: string, tt: TrangThaiViec) {
    const x = cv.find((v) => v.id === id); if (!x || x.tt === tt) return;
    await ghi('congViec', { ...x, tt, xong: tt === 'xong' ? Date.now() : undefined }); await tai();
  }
  async function themDa() {
    if (!daMoi.trim()) return;
    const d = { id: taoId(), ten: daMoi.trim(), mau: MAU_DA[da.length % MAU_DA.length], tao: Date.now() };
    await ghi('duAn', d); setDaMoi(''); setLocDa(d.id); await tai();
  }

  /** AI trả mảng JSON [{ten, moTa, uuTien, soNgay}] → tạo việc vào dự án đang lọc. */
  async function aiChiaViec(mucTieu: string) {
    const ra = await ai.hoi('Bạn là quản lý dự án cho doanh nghiệp nhỏ. Chia mục tiêu thành 4-8 việc cụ thể, làm được trong vài ngày. Chỉ trả về mảng JSON: [{"ten":"...","moTa":"...","uuTien":"thap|vua|cao","soNgay":3}] không giải thích thêm.',
      `Mục tiêu: ${mucTieu}\nNhân sự: ${nv.map((x) => `${x.ten} (${x.chucVu || 'NV'})`).join(', ') || 'chưa có'}`);
    const ds = docMang<{ ten?: string; moTa?: string; uuTien?: string; soNgay?: number }>(ra);
    if (!ds.length) { setBao('AI chưa trả đúng định dạng danh sách — thử lại hoặc đổi model.'); return; }
    let t = Date.now();
    for (const v of ds) if (v.ten) {
      const han = v.soNgay ? new Date(Date.now() + Number(v.soNgay) * 86400000).toISOString().slice(0, 10) : '';
      await ghi('congViec', { ...viecMoi(locDa), ten: String(v.ten), moTa: String(v.moTa || ''), uuTien: (['thap', 'vua', 'cao'].includes(String(v.uuTien)) ? v.uuTien : 'vua') as CongViec['uuTien'], han, tao: t++ });
    }
    setBao(`AI đã tạo ${ds.length} việc${locDa ? ' trong dự án ' + duAn(locDa)?.ten : ''}. Xem ở tab Bảng.`); await tai();
  }

  const The = ({ x }: { x: CongViec }) => (
    <div draggable onDragStart={() => setKeo(x.id)} onClick={() => setSua(x)}
      className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 p-3 cursor-pointer hover:border-[#2f9e44] text-sm">
      {duAn(x.duAnId) && <span className="text-[11px] font-medium" style={{ color: duAn(x.duAnId)!.mau }}>{duAn(x.duAnId)!.ten}</span>}
      <div className="font-medium text-gray-800 dark:text-gray-100">{x.ten}</div>
      <div className="flex flex-wrap items-center gap-2 mt-1.5 text-xs text-gray-500">
        {x.uuTien === 'cao' && <span className="px-1.5 rounded bg-rose-500/15 text-rose-600">Gấp</span>}
        {x.han && <span className={qua(x) ? 'text-rose-600 font-medium' : ''}><i className="ri-calendar-line" /> {ngayVN(x.han)}</span>}
        {x.nguoiId && <span><i className="ri-user-line" /> {tenNguoi(x.nguoiId)}</span>}
      </div>
    </div>
  );

  return (
    <KhungUngDung duong="/dashboard/ung-dung/cong-viec" tieuDe="Công việc & dự án" icon="ri-task-line"
      mo="Bảng việc kéo thả theo dự án, giao người làm, hạn chót; AI chia mục tiêu thành việc cụ thể.">
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4 mb-5">
        <ChiSo icon="ri-folder-3-line" mau="lam" nhan="Dự án" so={String(da.length)} />
        <ChiSo icon="ri-loader-4-line" mau="tim" nhan="Đang làm" so={String(cv.filter((x) => x.tt === 'dang-lam').length)} phu={`${cv.filter((x) => x.tt === 'can-lam').length} chưa bắt đầu`} />
        <ChiSo icon="ri-alarm-warning-line" mau="do" nhan="Quá hạn" so={String(quaHan)} />
        <ChiSo icon="ri-checkbox-circle-line" mau="xanh" nhan="Xong 7 ngày qua" so={String(cv.filter((x) => x.xong && x.xong > Date.now() - 7 * 86400000).length)} />
      </div>
      <Tabs<Tab> ds={[{ id: 'bang', ten: 'Bảng', icon: 'ri-layout-column-line', dem: loc.length }, { id: 'cua-toi', ten: 'Theo người', icon: 'ri-user-star-line' }, { id: 'ai', ten: 'AI chia việc', icon: 'ri-sparkling-2-line' }]} chon={tab} dat={setTab} />
      {bao && <p className="mb-3 text-sm text-gray-600 dark:text-gray-300" role="status">{bao}</p>}

      <div className="flex flex-wrap gap-2 mb-3">
        <select aria-label="Lọc dự án" className={o + ' max-w-[12rem]'} value={locDa} onChange={(e) => setLocDa(e.target.value)}>
          <option value="">Tất cả dự án</option>{da.map((d) => <option key={d.id} value={d.id}>{d.ten}</option>)}
        </select>
        <select aria-label="Lọc người làm" className={o + ' max-w-[12rem]'} value={locNguoi} onChange={(e) => setLocNguoi(e.target.value)}>
          <option value="">Mọi người</option>{nv.map((d) => <option key={d.id} value={d.id}>{d.ten}</option>)}
        </select>
        <input className={o + ' flex-1 min-w-[10rem]'} placeholder="Tìm việc…" value={tim} onChange={(e) => setTim(e.target.value)} />
        <input className={o + ' max-w-[11rem]'} placeholder="Tên dự án mới" value={daMoi} onChange={(e) => setDaMoi(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void themDa()} />
        <button className={nutVien} onClick={() => void themDa()}><i className="ri-folder-add-line" /> Dự án</button>
        <button className={nut} onClick={() => setSua(viecMoi(locDa))}><i className="ri-add-line" /> Việc mới</button>
      </div>

      {tab === 'bang' && (
        <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
          {TT_VIEC.map((c) => {
            const ds = loc.filter((x) => x.tt === c.id);
            return (
              <div key={c.id} data-cot={c.id} onDragOver={(e) => e.preventDefault()} onDrop={() => { if (keo) void doiTT(keo, c.id); setKeo(''); }}
                className="rounded-2xl bg-gray-50 dark:bg-gray-800/60 p-2.5 min-h-[8rem] flex flex-col gap-2">
                <div className="flex items-center gap-2 px-1 text-sm font-semibold text-gray-700 dark:text-gray-200">
                  <span className={'w-2 h-2 rounded-full ' + c.mau} />{c.ten}<span className="text-gray-400 font-normal">{ds.length}</span>
                  <button aria-label={'Thêm việc vào ' + c.ten} className="ml-auto text-gray-400 hover:text-[#2f9e44]" onClick={() => setSua(viecMoi(locDa, c.id))}><i className="ri-add-line" /></button>
                </div>
                {ds.map((x) => <The key={x.id} x={x} />)}
              </div>
            );
          })}
        </div>
      )}

      {tab === 'cua-toi' && (
        <div className="grid gap-3 md:grid-cols-2">
          {[...nv.map((n) => ({ id: n.id, ten: n.ten })), { id: '', ten: 'Chưa giao' }].map((n) => {
            const ds = loc.filter((x) => x.nguoiId === n.id && x.tt !== 'xong');
            if (!ds.length && n.id === '') return null;
            return (
              <div key={n.id || 'trong'} className={the + ' p-3'}>
                <div className="font-semibold text-sm mb-2">{n.ten} <span className="text-gray-400 font-normal">· {ds.length} việc đang mở{ds.filter(qua).length ? `, ${ds.filter(qua).length} quá hạn` : ''}</span></div>
                <div className="grid gap-2">{ds.map((x) => <The key={x.id} x={x} />)}{!ds.length && <p className="text-xs text-gray-500">Không có việc đang mở.</p>}</div>
              </div>
            );
          })}
          {!nv.length && <Trong icon="ri-team-line" tieuDe="Chưa có nhân viên" mo="Thêm nhân viên ở module Nhân sự để giao việc." />}
        </div>
      )}

      {tab === 'ai' && (
        <div className={the + ' p-4'}>
          <HopAI ai={ai} heThong="Bạn là quản lý vận hành cho doanh nghiệp nhỏ ở Việt Nam. Dựa vào số liệu, không bịa. Dùng markdown ngắn gọn."
            ngCanh={() => `Hôm nay ${homNay()}. Việc đang mở:\n` + cv.filter((x) => x.tt !== 'xong').map((x) => `- [${TT_VIEC.find((t) => t.id === x.tt)?.ten}] ${x.ten} · ${tenNguoi(x.nguoiId) || 'chưa giao'} · hạn ${x.han || 'không'}${qua(x) ? ' (QUÁ HẠN)' : ''}`).join('\n')}
            goiY={['Tóm tắt tiến độ và việc nào đang tắc', 'Ai đang quá tải, nên chia lại thế nào?', 'Viết báo cáo tuần gửi sếp']}
            them={<ChiaViec dang={ai.dang} chay={aiChiaViec} />} />
          <p className="text-xs text-gray-500 mt-3">“Chia thành việc” tạo việc vào dự án đang chọn ở bộ lọc phía trên{locDa ? ` (${duAn(locDa)?.ten})` : ' (chưa chọn — việc không thuộc dự án nào)'}.</p>
        </div>
      )}

      <Hop mo={!!sua} dong={() => setSua(null)} tieuDe={sua?.tao ? 'Sửa việc' : 'Việc mới'}>
        {sua && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 sm:col-span-2"><span className={nhan}>Tên việc</span><input autoFocus className={o} value={sua.ten} onChange={(e) => setSua({ ...sua, ten: e.target.value })} /></label>
            <label className="grid gap-1 sm:col-span-2"><span className={nhan}>Mô tả</span><textarea className={o} rows={3} value={sua.moTa} onChange={(e) => setSua({ ...sua, moTa: e.target.value })} /></label>
            <label className="grid gap-1"><span className={nhan}>Dự án</span><select className={o} value={sua.duAnId} onChange={(e) => setSua({ ...sua, duAnId: e.target.value })}><option value="">—</option>{da.map((d) => <option key={d.id} value={d.id}>{d.ten}</option>)}</select></label>
            <label className="grid gap-1"><span className={nhan}>Người làm</span><select className={o} value={sua.nguoiId} onChange={(e) => setSua({ ...sua, nguoiId: e.target.value })}><option value="">Chưa giao</option>{nv.map((d) => <option key={d.id} value={d.id}>{d.ten}</option>)}</select></label>
            <label className="grid gap-1"><span className={nhan}>Hạn chót</span><input type="date" className={o} value={sua.han} onChange={(e) => setSua({ ...sua, han: e.target.value })} /></label>
            <label className="grid gap-1"><span className={nhan}>Ưu tiên</span><select className={o} value={sua.uuTien} onChange={(e) => setSua({ ...sua, uuTien: e.target.value as CongViec['uuTien'] })}>{Object.entries(TEN_UU_TIEN).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label className="grid gap-1 sm:col-span-2"><span className={nhan}>Trạng thái</span>
              <div className="flex flex-wrap gap-1">{TT_VIEC.map((t) => <button key={t.id} type="button" className={nutNho + (sua.tt === t.id ? ' !border-[#2f9e44] !text-[#2f9e44]' : '')} onClick={() => setSua({ ...sua, tt: t.id })}>{t.ten}</button>)}</div></label>
            <div className="sm:col-span-2 flex justify-between gap-2">
              {sua.tao ? <button className={nutVien} onClick={async () => { await xoa('congViec', sua.id); setSua(null); await tai(); }}>Xoá</button> : <span />}
              <button className={nut} onClick={() => void luu(sua)}>Lưu</button>
            </div>
          </div>
        )}
      </Hop>
    </KhungUngDung>
  );
}

function ChiaViec({ dang, chay }: { dang: boolean; chay: (m: string) => void }) {
  const [m, setM] = useState('');
  return (
    <span className="flex gap-2 flex-1 min-w-[16rem]">
      <input className={o} placeholder="Mục tiêu, vd: Mở bán bộ sưu tập Tết trên TikTok Shop" value={m} onChange={(e) => setM(e.target.value)} />
      <button className={nutVien + ' whitespace-nowrap'} disabled={dang || !m.trim()} onClick={() => chay(m)}><i className="ri-magic-line" /> Chia thành việc</button>
    </span>
  );
}
