import { useCallback, useEffect, useState } from 'react';
import KhungUngDung from './KhungUngDung';
import * as erp from '../../../lib/erp-db';
import * as ns from '../../../lib/nhan-su-db';
import { docHet, ghi, xoa, cacNgay, TEN_DON, type DonDuyet, type LoaiDon } from '../../../lib/van-hanh-db';
import { o, the, nut, nutVien, nutNho, nhan, ChiSo, Tabs, Trong, Hop, ngayVN } from './erp-ui';
import { useAI, ChonModelAI } from './ai-van-hanh';

/**
 * Duyệt đơn kiểu Lark Approval. Duyệt xong tự ghi sang module khác:
 * nghỉ phép → chấm công "P"; tạm ứng/đề nghị chi → phiếu chi ở Thu chi; tăng ca → giờ tăng ca ở chấm công.
 */
type Tab = 'cho' | 'da' | 'tat-ca';
const donMoi = (): DonDuyet => ({ id: erp.taoId(), loai: 'nghi-phep', nguoiId: '', tu: erp.homNay(), den: erp.homNay(), soTien: 0, gio: 0, lyDo: '', tt: 'cho', yKien: '', tao: 0 });

export default function DuyetDonTrang() {
  const [tab, setTab] = useState<Tab>('cho');
  const [ds, setDs] = useState<DonDuyet[]>([]);
  const [nv, setNv] = useState<ns.NhanVien[]>([]);
  const [sua, setSua] = useState<DonDuyet | null>(null);
  const [xem, setXem] = useState<DonDuyet | null>(null);
  const [bao, setBao] = useState('');
  const ai = useAI();

  const tai = useCallback(async () => {
    const [a, b] = await Promise.all([docHet<DonDuyet>('donDuyet'), ns.docHet<ns.NhanVien>('nhanVien')]);
    setDs(a.sort((x, y) => y.tao - x.tao)); setNv(b);
  }, []);
  useEffect(() => { tai().catch((e) => setBao('Không mở được dữ liệu trình duyệt: ' + String(e))); }, [tai]);

  const ten = (id: string) => nv.find((x) => x.id === id)?.ten || '—';
  const loc = ds.filter((x) => tab === 'tat-ca' || (tab === 'cho' ? x.tt === 'cho' : x.tt !== 'cho'));
  const coTien = (l: LoaiDon) => l === 'tam-ung' || l === 'de-nghi-chi';
  const tom = (d: DonDuyet) => d.loai === 'nghi-phep' ? `${ngayVN(d.tu)}${d.den && d.den !== d.tu ? ' → ' + ngayVN(d.den) : ''} · ${cacNgay(d.tu, d.den).length} ngày`
    : coTien(d.loai) ? erp.vnd(d.soTien) : d.loai === 'tang-ca' ? `${d.gio} giờ ngày ${ngayVN(d.tu)}` : ngayVN(d.tu);

  async function guiDon(d: DonDuyet) {
    if (!d.nguoiId) { setBao('Chọn người đề nghị.'); return; }
    if (coTien(d.loai) && !(d.soTien > 0)) { setBao('Nhập số tiền.'); return; }
    if (d.loai === 'tang-ca' && !(d.gio > 0)) { setBao('Nhập số giờ tăng ca.'); return; }
    await ghi('donDuyet', { ...d, tao: d.tao || Date.now() }); setSua(null); setBao('Đã gửi đơn, chờ duyệt.'); setTab('cho'); await tai();
  }

  /** Duyệt và ghi tác động sang Nhân sự / Thu chi. Trả về mô tả việc đã ghi để báo người dùng. */
  async function xuLy(d: DonDuyet, duyet: boolean) {
    let them = '';
    const xong: DonDuyet = { ...d, tt: duyet ? 'duyet' : 'tu-choi', xuLy: Date.now() };
    if (duyet && d.loai === 'nghi-phep') {
      const ngay = cacNgay(d.tu, d.den).filter((x) => !ns.laChuNhat(x));
      for (const n of ngay) await ns.ghi('chamCong', { id: `${d.nguoiId}|${n}`, nvId: d.nguoiId, ngay: n, tt: 'phep', gio: 0, tangCa: 0 });
      them = `ghi ${ngay.length} ngày phép vào chấm công`;
    }
    if (duyet && d.loai === 'tang-ca') {
      const cu = (await ns.docHet<ns.ChamCong>('chamCong')).find((c) => c.id === `${d.nguoiId}|${d.tu}`);
      await ns.ghi('chamCong', { ...(cu || { id: `${d.nguoiId}|${d.tu}`, nvId: d.nguoiId, ngay: d.tu, tt: 'di', gio: 0 }), tangCa: (cu?.tangCa || 0) + d.gio });
      them = `cộng ${d.gio} giờ tăng ca ngày ${ngayVN(d.tu)}`;
    }
    if (duyet && coTien(d.loai) && !d.thuChiId) {
      const tc: erp.ThuChi = { id: erp.taoId(), ngay: erp.homNay(), loai: 'chi', soTien: d.soTien, hangMuc: d.loai === 'tam-ung' ? 'Lương' : 'Chi khác',
        ghiChu: `${TEN_DON[d.loai].ten} · ${ten(d.nguoiId)}${d.lyDo ? ' · ' + d.lyDo.slice(0, 60) : ''}`, tao: Date.now() };
      await erp.ghi('thuChi', tc); xong.thuChiId = tc.id;
      them = `tạo phiếu chi ${erp.vnd(d.soTien)} ở Thu chi`;
    }
    await ghi('donDuyet', xong); setXem(null);
    setBao(`${duyet ? 'Đã duyệt' : 'Đã từ chối'} đơn của ${ten(d.nguoiId)}${them ? ' — ' + them : ''}.`); await tai();
  }

  async function aiViet(d: DonDuyet, laYKien: boolean) {
    const r = await ai.hoi(laYKien ? 'Bạn là quản lý, viết ý kiến duyệt/từ chối 1-2 câu lịch sự, chỉ trả về câu đó.' : 'Viết lý do cho đơn đề nghị nội bộ, 2-3 câu, lịch sự, chỉ trả về nội dung lý do.',
      `Loại đơn: ${TEN_DON[d.loai].ten}. Người: ${ten(d.nguoiId)}. Chi tiết: ${tom(d)}. Ghi chú: ${d.lyDo || '(trống)'}`);
    if (r) laYKien ? setXem({ ...d, yKien: r.trim() }) : setSua({ ...d, lyDo: r.trim() });
  }

  const choDuyet = ds.filter((x) => x.tt === 'cho');
  return (
    <KhungUngDung duong="/dashboard/ung-dung/duyet-don" tieuDe="Duyệt đơn" icon="ri-file-check-line"
      mo="Nghỉ phép, tạm ứng, đề nghị thanh toán, tăng ca. Duyệt xong tự ghi vào chấm công và sổ thu chi.">
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4 mb-5">
        <ChiSo icon="ri-hourglass-line" mau="vang" nhan="Chờ duyệt" so={String(choDuyet.length)} />
        <ChiSo icon="ri-money-dollar-circle-line" mau="cam" nhan="Tiền chờ duyệt" so={erp.vnd(choDuyet.filter((x) => coTien(x.loai)).reduce((s, x) => s + x.soTien, 0))} />
        <ChiSo icon="ri-check-double-line" mau="xanh" nhan="Đã duyệt" so={String(ds.filter((x) => x.tt === 'duyet').length)} />
        <ChiSo icon="ri-close-circle-line" mau="do" nhan="Từ chối" so={String(ds.filter((x) => x.tt === 'tu-choi').length)} />
      </div>
      <div className="flex flex-wrap items-center gap-2 mb-1">
        <div className="flex-1"><Tabs<Tab> ds={[{ id: 'cho', ten: 'Chờ duyệt', icon: 'ri-hourglass-line', dem: choDuyet.length }, { id: 'da', ten: 'Đã xử lý', icon: 'ri-history-line' }, { id: 'tat-ca', ten: 'Tất cả', icon: 'ri-list-check' }]} chon={tab} dat={setTab} /></div>
        <button className={nut} onClick={() => setSua(donMoi())}><i className="ri-add-line" /> Tạo đơn</button>
      </div>
      {bao && <p className="mb-3 text-sm text-gray-600 dark:text-gray-300" role="status">{bao}</p>}
      {!nv.length && <p className="mb-3 text-sm text-amber-600">Chưa có nhân viên — thêm ở module Nhân sự trước khi tạo đơn.</p>}

      {loc.length ? (
        <div className="grid gap-2">
          {loc.map((d) => (
            <button key={d.id} onClick={() => setXem(d)} className={the + ' p-3 text-left flex items-center gap-3 hover:border-[#2f9e44]'}>
              <i className={TEN_DON[d.loai].icon + ' text-xl text-[#2f9e44]'} />
              <div className="flex-1 min-w-0">
                <div className="font-medium text-sm">{TEN_DON[d.loai].ten} · {ten(d.nguoiId)}</div>
                <div className="text-xs text-gray-500 truncate">{tom(d)}{d.lyDo ? ' · ' + d.lyDo : ''}</div>
              </div>
              <span className={'text-xs px-2 py-0.5 rounded-full ' + (d.tt === 'cho' ? 'bg-amber-500/15 text-amber-700' : d.tt === 'duyet' ? 'bg-emerald-500/15 text-emerald-700' : 'bg-rose-500/15 text-rose-700')}>
                {d.tt === 'cho' ? 'Chờ duyệt' : d.tt === 'duyet' ? 'Đã duyệt' : 'Từ chối'}</span>
            </button>
          ))}
        </div>
      ) : <Trong icon="ri-file-check-line" tieuDe={tab === 'cho' ? 'Không có đơn chờ duyệt' : 'Chưa có đơn'} mo="Bấm “Tạo đơn” để gửi đơn nghỉ phép, tạm ứng, đề nghị chi hoặc tăng ca." />}

      <Hop mo={!!sua} dong={() => setSua(null)} tieuDe="Tạo đơn">
        {sua && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1"><span className={nhan}>Loại đơn</span><select className={o} value={sua.loai} onChange={(e) => setSua({ ...sua, loai: e.target.value as LoaiDon })}>{Object.entries(TEN_DON).map(([k, v]) => <option key={k} value={k}>{v.ten}</option>)}</select></label>
            <label className="grid gap-1"><span className={nhan}>Người đề nghị</span><select className={o} value={sua.nguoiId} onChange={(e) => setSua({ ...sua, nguoiId: e.target.value })}><option value="">Chọn…</option>{nv.filter((x) => !x.nghi).map((x) => <option key={x.id} value={x.id}>{x.ten}</option>)}</select></label>
            <label className="grid gap-1"><span className={nhan}>{sua.loai === 'nghi-phep' ? 'Từ ngày' : 'Ngày'}</span><input type="date" className={o} value={sua.tu} onChange={(e) => setSua({ ...sua, tu: e.target.value, den: sua.den < e.target.value ? e.target.value : sua.den })} /></label>
            {sua.loai === 'nghi-phep' && <label className="grid gap-1"><span className={nhan}>Đến ngày</span><input type="date" className={o} value={sua.den} min={sua.tu} onChange={(e) => setSua({ ...sua, den: e.target.value })} /></label>}
            {coTien(sua.loai) && <label className="grid gap-1"><span className={nhan}>Số tiền (đ)</span><input inputMode="numeric" className={o} value={sua.soTien || ''} onChange={(e) => setSua({ ...sua, soTien: Number(e.target.value.replace(/\D/g, '')) })} /></label>}
            {sua.loai === 'tang-ca' && <label className="grid gap-1"><span className={nhan}>Số giờ</span><input type="number" min={0} step={0.5} className={o} value={sua.gio || ''} onChange={(e) => setSua({ ...sua, gio: Number(e.target.value) })} /></label>}
            <label className="grid gap-1 sm:col-span-2"><span className={nhan}>Lý do</span><textarea className={o} rows={3} value={sua.lyDo} onChange={(e) => setSua({ ...sua, lyDo: e.target.value })} /></label>
            <div className="sm:col-span-2 flex flex-wrap justify-between gap-2">
              <span className="flex items-center gap-2"><button className={nutNho} disabled={ai.dang || !ai.model} onClick={() => void aiViet(sua, false)}><i className="ri-sparkling-2-line" /> {ai.dang ? 'Đang viết…' : 'AI viết lý do'}</button></span>
              <button className={nut} onClick={() => void guiDon(sua)}>Gửi đơn</button>
            </div>
            {ai.loi && <p className="sm:col-span-2 text-sm text-rose-600">{ai.loi}</p>}
          </div>
        )}
      </Hop>

      <Hop mo={!!xem} dong={() => setXem(null)} tieuDe={xem ? TEN_DON[xem.loai].ten + ' · ' + ten(xem.nguoiId) : ''}>
        {xem && (
          <div className="grid gap-3 text-sm">
            <div><span className={nhan}>Chi tiết</span><div>{tom(xem)}</div></div>
            <div><span className={nhan}>Lý do</span><div className="whitespace-pre-wrap">{xem.lyDo || '—'}</div></div>
            {xem.tt === 'cho' ? (<>
              <label className="grid gap-1"><span className={nhan}>Ý kiến người duyệt</span><textarea className={o} rows={2} value={xem.yKien} onChange={(e) => setXem({ ...xem, yKien: e.target.value })} /></label>
              <ChonModelAI ai={ai} />
              <div className="flex flex-wrap gap-2 justify-between">
                <span className="flex gap-2">
                  <button className={nutVien} disabled={ai.dang} onClick={() => void aiViet(xem, true)}><i className="ri-sparkling-2-line" /> AI gợi ý ý kiến</button>
                  <button className={nutVien} onClick={async () => { await xoa('donDuyet', xem.id); setXem(null); await tai(); }}>Xoá đơn</button>
                </span>
                <span className="flex gap-2">
                  <button className={nutVien + ' !text-rose-600'} onClick={() => void xuLy(xem, false)}>Từ chối</button>
                  <button className={nut} onClick={() => void xuLy(xem, true)}>Duyệt</button>
                </span>
              </div>
              <p className="text-xs text-gray-500">{xem.loai === 'nghi-phep' ? 'Duyệt sẽ ghi “P” (phép có lương) vào chấm công các ngày trên, trừ Chủ nhật.' : coTien(xem.loai) ? 'Duyệt sẽ tạo phiếu chi ở module Thu chi.' : xem.loai === 'tang-ca' ? 'Duyệt sẽ cộng giờ tăng ca vào chấm công ngày đó.' : 'Đơn này không ghi sang module khác.'}</p>
            </>) : (
              <div><span className={nhan}>Kết quả</span><div>{xem.tt === 'duyet' ? 'Đã duyệt' : 'Từ chối'}{xem.xuLy ? ' lúc ' + new Date(xem.xuLy).toLocaleString('vi-VN') : ''}{xem.yKien ? ' — ' + xem.yKien : ''}{xem.thuChiId ? ' · đã tạo phiếu chi' : ''}</div></div>
            )}
          </div>
        )}
      </Hop>
    </KhungUngDung>
  );
}
