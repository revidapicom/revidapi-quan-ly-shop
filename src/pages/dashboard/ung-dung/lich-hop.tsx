import { useCallback, useEffect, useState } from 'react';
import KhungUngDung from './KhungUngDung';
import ChuMarkdown from '../components/ChuMarkdown';
import { taoId, homNay } from '../../../lib/erp-db';
import { docHet as docNs, type NhanVien } from '../../../lib/nhan-su-db';
import { docHet, ghi, xoa, docMang, type LichHop, type CongViec } from '../../../lib/van-hanh-db';
import { o, the, nut, nutVien, nutNho, nhan, Trong, Hop, ngayVN } from './erp-ui';
import { useAI, ChonModelAI } from './ai-van-hanh';

/** Lịch họp: lên lịch, người tham dự, ghi chú → AI viết biên bản và tách việc cần làm sang module Công việc. */
const hopMoi = (): LichHop => ({ id: taoId(), ten: '', ngay: homNay(), gio: '09:00', phut: 30, diaDiem: '', nguoiIds: [], ghiChu: '', bienBan: '', tao: 0 });

export default function LichHopTrang() {
  const [ds, setDs] = useState<LichHop[]>([]);
  const [nv, setNv] = useState<NhanVien[]>([]);
  const [sua, setSua] = useState<LichHop | null>(null);
  const [bao, setBao] = useState('');
  const ai = useAI();

  const tai = useCallback(async () => {
    const [a, b] = await Promise.all([docHet<LichHop>('lichHop'), docNs<NhanVien>('nhanVien')]);
    setDs(a.sort((x, y) => (x.ngay + x.gio).localeCompare(y.ngay + y.gio))); setNv(b.filter((x) => !x.nghi));
  }, []);
  useEffect(() => { void tai(); }, [tai]);

  const ten = (ids: string[]) => ids.map((i) => nv.find((x) => x.id === i)?.ten).filter(Boolean).join(', ');
  const sap = ds.filter((x) => x.ngay >= homNay());
  const qua = ds.filter((x) => x.ngay < homNay()).reverse();

  async function luu(x: LichHop) {
    if (!x.ten.trim()) { setBao('Cần tên cuộc họp.'); return; }
    await ghi('lichHop', { ...x, tao: x.tao || Date.now() }); setSua(null); setBao(''); await tai();
  }
  async function bienBan(x: LichHop) {
    const r = await ai.hoi('Bạn là thư ký cuộc họp. Từ ghi chú thô, viết biên bản markdown: mục tiêu, nội dung đã thống nhất, việc cần làm (ai — hạn). Cuối cùng thêm khối ```json chứa mảng [{"ten":"...","nguoi":"tên người hoặc rỗng","han":"YYYY-MM-DD hoặc rỗng"}] các việc cần làm.',
      `Cuộc họp: ${x.ten} ngày ${x.ngay}. Tham dự: ${ten(x.nguoiIds) || 'không ghi'}.\nGhi chú:\n${x.ghiChu}`);
    if (r) setSua({ ...x, bienBan: r.trim() });
  }
  async function taoViec(x: LichHop) {
    const ds2 = docMang<{ ten?: string; nguoi?: string; han?: string }>(x.bienBan);
    if (!ds2.length) { setBao('Biên bản chưa có danh sách việc dạng JSON.'); return; }
    let t = Date.now();
    for (const v of ds2) if (v.ten) {
      const n = nv.find((k) => v.nguoi && k.ten.toLowerCase().includes(String(v.nguoi).toLowerCase()));
      const cv: CongViec = { id: taoId(), duAnId: '', ten: String(v.ten), moTa: 'Từ cuộc họp: ' + x.ten, nguoiId: n?.id || '', han: /^\d{4}-\d{2}-\d{2}$/.test(String(v.han)) ? String(v.han) : '', uuTien: 'vua', tt: 'can-lam', tao: t++ };
      await ghi('congViec', cv);
    }
    setBao(`Đã tạo ${ds2.length} việc ở module Công việc.`);
  }

  const Dong = ({ x }: { x: LichHop }) => (
    <button onClick={() => setSua(x)} className={the + ' p-3 text-left flex gap-3 items-center hover:border-[#2f9e44]'}>
      <div className="text-center w-14 shrink-0"><div className="text-xs text-gray-500">{ngayVN(x.ngay)}</div><div className="font-semibold">{x.gio}</div></div>
      <div className="min-w-0 flex-1"><div className="font-medium text-sm">{x.ten}</div>
        <div className="text-xs text-gray-500 truncate">{x.phut} phút{x.diaDiem ? ' · ' + x.diaDiem : ''}{x.nguoiIds.length ? ' · ' + ten(x.nguoiIds) : ''}</div></div>
      {x.bienBan && <span className="text-xs text-emerald-600"><i className="ri-file-text-line" /> Biên bản</span>}
    </button>
  );

  return (
    <KhungUngDung duong="/dashboard/ung-dung/lich-hop" tieuDe="Lịch họp" icon="ri-calendar-event-line"
      mo="Lên lịch họp, ghi chú; AI viết biên bản và tạo việc cần làm sang Công việc.">
      <div className="flex justify-between items-center mb-3"><p className="text-sm text-gray-600 dark:text-gray-300" role="status">{bao}</p><button className={nut} onClick={() => setSua(hopMoi())}><i className="ri-add-line" /> Cuộc họp</button></div>
      <h3 className="text-sm font-semibold mb-2">Sắp tới ({sap.length})</h3>
      <div className="grid gap-2 mb-5">{sap.map((x) => <Dong key={x.id} x={x} />)}{!sap.length && <Trong icon="ri-calendar-event-line" tieuDe="Chưa có lịch họp sắp tới" mo="Bấm “Cuộc họp” để lên lịch." />}</div>
      {!!qua.length && <><h3 className="text-sm font-semibold mb-2">Đã họp</h3><div className="grid gap-2">{qua.map((x) => <Dong key={x.id} x={x} />)}</div></>}

      <Hop mo={!!sua} dong={() => setSua(null)} tieuDe={sua?.tao ? 'Cuộc họp' : 'Lên lịch họp'}>
        {sua && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 sm:col-span-2"><span className={nhan}>Tên cuộc họp</span><input className={o} value={sua.ten} onChange={(e) => setSua({ ...sua, ten: e.target.value })} /></label>
            <label className="grid gap-1"><span className={nhan}>Ngày</span><input type="date" className={o} value={sua.ngay} onChange={(e) => setSua({ ...sua, ngay: e.target.value })} /></label>
            <label className="grid gap-1"><span className={nhan}>Giờ · số phút</span><span className="flex gap-1"><input type="time" className={o} value={sua.gio} onChange={(e) => setSua({ ...sua, gio: e.target.value })} /><input type="number" className={o + ' max-w-[5rem]'} value={sua.phut} onChange={(e) => setSua({ ...sua, phut: Number(e.target.value) })} /></span></label>
            <label className="grid gap-1 sm:col-span-2"><span className={nhan}>Địa điểm / link họp</span><input className={o} value={sua.diaDiem} onChange={(e) => setSua({ ...sua, diaDiem: e.target.value })} /></label>
            <div className="grid gap-1 sm:col-span-2"><span className={nhan}>Người tham dự</span><div className="flex flex-wrap gap-1">
              {nv.map((n) => { const co = sua.nguoiIds.includes(n.id); return <button key={n.id} type="button" className={nutNho + (co ? ' !border-[#2f9e44] !text-[#2f9e44]' : '')} onClick={() => setSua({ ...sua, nguoiIds: co ? sua.nguoiIds.filter((i) => i !== n.id) : [...sua.nguoiIds, n.id] })}>{n.ten}</button>; })}
              {!nv.length && <span className="text-xs text-gray-500">Thêm nhân viên ở module Nhân sự.</span>}</div></div>
            <label className="grid gap-1 sm:col-span-2"><span className={nhan}>Ghi chú trong buổi họp</span><textarea className={o} rows={4} value={sua.ghiChu} onChange={(e) => setSua({ ...sua, ghiChu: e.target.value })} /></label>
            <div className="sm:col-span-2 flex flex-wrap gap-2 items-center">
              <button className={nutVien} disabled={ai.dang || !ai.model || !sua.ghiChu.trim()} onClick={() => void bienBan(sua)}><i className="ri-sparkling-2-line" /> {ai.dang ? 'Đang viết…' : 'AI viết biên bản'}</button>
              <ChonModelAI ai={ai} />
            </div>
            {ai.loi && <p className="sm:col-span-2 text-sm text-rose-600">{ai.loi}</p>}
            {(sua.bienBan || (ai.dang && ai.ra)) && <div className="sm:col-span-2 rounded-xl bg-gray-50 dark:bg-gray-800 p-3 text-sm max-h-72 overflow-auto"><ChuMarkdown chu={sua.bienBan || ai.ra} /></div>}
            <div className="sm:col-span-2 flex justify-between gap-2 flex-wrap">
              <span className="flex gap-2">{sua.tao ? <button className={nutVien} onClick={async () => { await xoa('lichHop', sua.id); setSua(null); await tai(); }}>Xoá</button> : null}
                {sua.bienBan && <button className={nutVien} onClick={() => void taoViec(sua)}>Tạo việc từ biên bản</button>}</span>
              <button className={nut} onClick={() => void luu(sua)}>Lưu</button>
            </div>
          </div>
        )}
      </Hop>
    </KhungUngDung>
  );
}
