import { useEffect, useState } from 'react';
import KhungLocal from './KhungLocal';
import { Link } from 'react-router-dom';
import { o, the, nut, nutVien, nutNho, nhan } from '../pages/dashboard/ung-dung/erp-ui';
import { BO_PHAN, toi } from '../lib/quyen';
import { docKetNoi, dangNhap, dangXuat, ngatKetNoi, dayHet, batDongBo, dongBoNgay, theoDoi, trangThai, mayChu, tuNoi } from '../lib/dong-bo';

/**
 * Kết nối bảng quản lý với máy chủ Kênh Chat: một kho dữ liệu chung cho chatbot và các phòng ban,
 * xuất CSV. Nạp dữ liệu (Excel, Sheet, Drive) ở trang Nạp dữ liệu.
 */
type Dem = { seq: number; dem: Record<string, number>; drive: string; driveGoiY: string[] };
const mang = (x: unknown) => (Array.isArray(x) ? x : x ? [x] : []).map(String);
const TEN: Record<string, string> = {
  sanPham: 'Hàng hoá', donHang: 'Đơn hàng', phieuKho: 'Phiếu kho', thuChi: 'Thu chi', lienHe: 'Khách hàng (CRM)',
  coHoi: 'Cơ hội', nhanVien: 'Nhân viên', chamCong: 'Chấm công', taiLieu: 'Tài liệu nội bộ', hoiThoai: 'Hội thoại chat', congViec: 'Công việc',
  donDuyet: 'Đơn từ (duyệt)', duAn: 'Dự án', lichHop: 'Lịch họp', ghiChu: 'Ghi chú', viec: 'Việc', baoGia: 'Báo giá', nhaCungCap: 'Nhà cung cấp',
};
const XUAT: [string, string, string][] = [['revidapi-erp', 'sanPham', 'Hàng hoá'], ['revidapi-erp', 'donHang', 'Đơn hàng'], ['revidapi-crm', 'lienHe', 'Khách hàng']];

type NhanVien = { id: string; ten: string; boPhan: string };

/** Chủ cấp tài khoản cho từng người, gắn bộ phận. Mật khẩu chỉ hiện một lần lúc tạo / đặt lại. */
function PhanQuyen() {
  const [ds, setDs] = useState<NhanVien[]>([]);
  const [ten, setTen] = useState(''); const [bp, setBp] = useState('banHang');
  const [mk, setMk] = useState<{ ten: string; mk: string } | null>(null);
  const [xoa, setXoa] = useState('');
  const [bao, setBao] = useState('');
  const tai = () => mayChu<{ cauHinh?: { nhanVien?: NhanVien[] } }>('/api/trang-thai').then((c) => setDs(c.cauHinh?.nhanVien || []), (e) => setBao(e.message));
  useEffect(() => { void tai(); }, []);
  const lam = async (than: Record<string, unknown>) => {
    setBao('');
    try {
      const r = await mayChu<{ matKhau?: string; ten?: string }>('/api/nhan-vien', than);
      if (r.matKhau) setMk({ ten: r.ten || ds.find((x) => x.id === than.id)?.ten || '', mk: r.matKhau });
      await tai(); return true;
    } catch (e) { setBao(e instanceof Error ? e.message : String(e)); return false; }
  };
  return (
    <section className={the + ' p-4 grid gap-3'}>
      <div>
        <h3 className="font-semibold"><i className="ri-shield-user-line text-indigo-600" /> Tài khoản & phân quyền</h3>
        <p className="text-sm text-gray-500">Mỗi người một mật khẩu riêng, đăng nhập ở trang Kết nối trên máy của họ. Máy chủ chỉ gửi dữ liệu bộ phận đó được xem; xoá tài khoản là người đó mất quyền ngay.</p>
      </div>
      <div className="overflow-x-auto"><table className="w-full text-sm min-w-[30rem]">
        <thead><tr className="text-left text-xs text-gray-500"><th className="py-1.5 font-medium">Bộ phận</th><th className="font-medium">Được dùng</th></tr></thead>
        <tbody>{Object.values(BO_PHAN).map((b) => <tr key={b.ten} className="border-t border-gray-100 dark:border-gray-800"><td className="py-1.5 pr-3 font-medium whitespace-nowrap">{b.ten}</td><td className="text-gray-600 dark:text-gray-400">{b.moTa}</td></tr>)}</tbody>
      </table></div>
      <form className="flex flex-wrap gap-2 items-end" onSubmit={(e) => { e.preventDefault(); if (ten.trim()) void lam({ viec: 'them', ten: ten.trim(), boPhan: bp }).then((ok) => { if (ok) setTen(''); }); }}>
        <label className="grid gap-1 flex-1 basis-48 min-w-0"><span className={nhan}>Tên nhân viên</span><input className={o} value={ten} onChange={(e) => setTen(e.target.value)} placeholder="VD: Lan bán hàng online" /></label>
        <label className="grid gap-1"><span className={nhan}>Bộ phận</span><select className={o + ' w-auto'} value={bp} onChange={(e) => setBp(e.target.value)}>{Object.entries(BO_PHAN).map(([id, b]) => <option key={id} value={id}>{b.ten}</option>)}</select></label>
        <button className={nut} disabled={!ten.trim()}>Tạo tài khoản</button>
      </form>
      {mk && <div className="rounded-lg bg-amber-500/10 text-amber-900 dark:text-amber-200 px-3 py-2 text-sm flex flex-wrap items-center gap-2" role="status">
        <span className="min-w-0">Mật khẩu của <b>{mk.ten}</b>: <code className="font-mono bg-white/60 dark:bg-black/30 px-1.5 rounded select-all break-all">{mk.mk}</code>. Chỉ hiện lần này, gửi riêng cho họ.</span>
        <button type="button" className={nutNho} onClick={() => setMk(null)}>Đã ghi lại</button></div>}
      {ds.length > 0 && <ul className="grid gap-1.5">{ds.map((x) => (
        <li key={x.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-gray-100 dark:border-gray-800 px-3 py-2 text-sm">
          <i className="ri-user-3-line text-gray-400" /><span className="font-medium flex-1 basis-32 min-w-0 truncate">{x.ten}</span>
          <select aria-label={'Bộ phận của ' + x.ten} className={o + ' w-auto py-1'} value={x.boPhan || ''} onChange={(e) => void lam({ viec: 'bo-phan', id: x.id, boPhan: e.target.value })}>
            <option value="">Chưa phân (chỉ việc chung)</option>{Object.entries(BO_PHAN).map(([id, b]) => <option key={id} value={id}>{b.ten}</option>)}</select>
          <button type="button" className={nutNho} onClick={() => void lam({ viec: 'doi-mk', id: x.id })}>Đặt lại mật khẩu</button>
          {xoa === x.id
            ? <><button type="button" className={nutNho + ' text-rose-600'} onClick={() => void lam({ viec: 'xoa', id: x.id }).then(() => setXoa(''))}>Xoá hẳn</button><button type="button" className={nutNho} onClick={() => setXoa('')}>Thôi</button></>
            : <button type="button" className={nutNho + ' text-rose-600'} onClick={() => setXoa(x.id)}>Xoá</button>}
        </li>))}</ul>}
      {bao && <p className="text-sm text-rose-600" role="alert">{bao}</p>}
    </section>
  );
}

export default function KetNoi() {
  const [k, setK] = useState(docKetNoi());
  const [tt, setTt] = useState(trangThai());
  const [url, setUrl] = useState(k?.url || (import.meta.env.VITE_KENH_URL as string | undefined) || (location.pathname.startsWith('/bang') ? location.origin : 'http://127.0.0.1:8790'));
  const [mk, setMk] = useState('');
  const [dem, setDem] = useState<Dem | null>(null);
  const [bao, setBao] = useState('');
  const [dang, setDang] = useState('');

  useEffect(() => theoDoi(setTt), []);
  const taiDem = () => mayChu<Dem>('/api/erp/dem').then((d0) => { const d = { ...d0, driveGoiY: mang(d0.driveGoiY) }; setDem(d); }, (e) => setBao(e.message));
  useEffect(() => { if (k) void taiDem(); }, [k, tt.luc]);

  const lam = async (ten: string, f: () => Promise<string>) => {
    setDang(ten); setBao('');
    try { setBao(await f()); } catch (e) { setBao(e instanceof Error ? e.message : String(e)); } finally { setDang(''); }
  };
  const noi = () => lam('noi', async () => { const x = await dangNhap(url, mk); setMk(''); setK(x); batDongBo(); dispatchEvent(new Event('revidapi-quyen')); return x.vai === 'nv' ? `Xin chào ${x.ten || ''}. Đang tải dữ liệu bộ phận ${toi().tenBoPhan}…` : 'Đã kết nối. Nếu đây là lần đầu, bấm “Đẩy dữ liệu đang có lên máy chủ”.'; });
  const ai = toi();
  const day = () => lam('day', async () => { const n = await dayHet((n) => setBao(`Đang đẩy… ${n.toLocaleString('vi-VN')} bản ghi`)); dongBoNgay(); return `Đã đẩy ${n.toLocaleString('vi-VN')} bản ghi. Chatbot đọc được giá, tồn kho và tài liệu ngay.`; });
  const xuat = (db: string, kho: string, ten: string) => lam('xuat', async () => {
    const x = docKetNoi()!;
    const r = await fetch(`${x.url}/api/erp/csv?db=${db}&kho=${kho}`, { headers: { 'X-Phien': x.phien } });
    if (!r.ok) throw new Error('Máy chủ trả ' + r.status);
    const a = document.createElement('a'); a.href = URL.createObjectURL(await r.blob()); a.download = kho + '.csv'; a.click();
    return `Đã xuất ${ten}.csv — mở bằng Excel hoặc kéo vào Google Sheet.`;
  });

  return (
    <KhungLocal duong="/ket-noi" tieuDe="Kết nối">
      <div className="max-w-4xl grid grid-cols-[minmax(0,1fr)] gap-4">
        <section className={the + ' p-4 grid gap-3'}>
          <div className="flex items-start gap-3">
            <span className={'w-10 h-10 rounded-xl grid place-items-center text-xl ' + (k && !tt.loi ? 'bg-emerald-500/15 text-emerald-600' : 'bg-gray-500/10 text-gray-500')}><i className="ri-plug-line" /></span>
            <div className="flex-1 min-w-0">
              <h2 className="font-semibold">Máy chủ Kênh Chat</h2>
              <p className="text-sm text-gray-500">Một kho dữ liệu chung: chatbot Zalo/Facebook/Telegram/Web đọc giá, tồn kho, tài liệu; tin khách, khách mới và đơn chốt từ chat tự về Hộp chat, CRM, Đơn hàng.</p>
            </div>
          </div>
          {k ? (
            <div className="grid gap-2 text-sm">
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                <span><span className={nhan}>Địa chỉ</span> <span className="font-mono">{k.url}</span></span>
                <span><span className={nhan}>Tài khoản</span> {ai.chu ? (k.tuDong ? 'Chủ · tự nối trên máy này, không cần mật khẩu' : 'Chủ') : `${ai.ten} · ${ai.tenBoPhan}`}</span>
                <span role="status">{tt.loi ? <span className="text-rose-600"><i className="ri-error-warning-line" /> {tt.loi}</span>
                  : tt.luc ? <span className="text-emerald-700 dark:text-emerald-400"><i className="ri-check-line" /> Đồng bộ lúc {new Date(tt.luc).toLocaleTimeString('vi-VN')}{tt.choGui ? ` · chờ gửi ${tt.choGui}` : ''}{tt.boQua ? ` · ${tt.boQua} thay đổi ngoài quyền không được lưu` : ''}</span> : 'Đang đồng bộ…'}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {ai.chu && <button className={nut} disabled={!!dang} onClick={() => void day()}><i className="ri-upload-cloud-2-line" /> {dang === 'day' ? 'Đang đẩy…' : 'Đẩy dữ liệu đang có lên máy chủ'}</button>}
                <button className={nutVien} onClick={() => dongBoNgay()}>Đồng bộ ngay</button>
                {k.tuDong && <button className={nutVien} onClick={() => { try { localStorage.setItem('revidapi-khong-tu-noi', '1'); } catch { /* bỏ qua */ } void dangXuat().then(() => { setK(null); setDem(null); dispatchEvent(new Event('revidapi-quyen')); }); }}>Đăng nhập tài khoản nhân viên</button>}
                {!k.tuDong && <button className={nutVien} onClick={() => void dangXuat().then(() => { setK(null); setDem(null); dispatchEvent(new Event('revidapi-quyen')); })}>{ai.chu ? 'Ngắt kết nối' : 'Đăng xuất'}</button>}
              </div>
            </div>
          ) : (
            <form className="grid gap-2 sm:grid-cols-[1fr_14rem_auto] items-end" onSubmit={(e) => { e.preventDefault(); void noi(); }}>
              <label className="grid gap-1"><span className={nhan}>Địa chỉ máy chủ</span><input className={o} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="http://127.0.0.1:8790" /></label>
              <label className="grid gap-1"><span className={nhan}>Mật khẩu (chủ hoặc nhân viên)</span><input type="password" autoComplete="current-password" className={o} value={mk} onChange={(e) => setMk(e.target.value)} /></label>
              <button className={nut} disabled={!mk || dang === 'noi'}>{dang === 'noi' ? 'Đang nối…' : 'Kết nối'}</button>
              <button type="button" className={nutVien + ' sm:col-span-3 justify-self-start'} disabled={!!dang} onClick={() => void (async () => { try { localStorage.removeItem('revidapi-khong-tu-noi'); } catch { /* bỏ qua */ } const n = await tuNoi(url); if (n) { setK(n); dispatchEvent(new Event('revidapi-quyen')); batDongBo(); } else setBao('Không tự nối được: chỉ chạy khi bảng mở trên chính máy chạy Kênh Chat.'); })()}>Dùng quyền Chủ trên máy này</button>
              <p className="sm:col-span-3 text-xs text-gray-500">Mở bảng trên chính máy chạy Kênh Chat thì tự nối, không cần ô này. Nhân viên dùng mật khẩu chủ cấp ở mục Tài khoản & phân quyền. Bảng quản lý chạy ở địa chỉ khác thì thêm địa chỉ đó vào biến KENH_BANG của máy chủ.</p>
            </form>
          )}
          {bao && <p className="text-sm rounded-lg bg-gray-50 dark:bg-gray-800 px-3 py-2" role="status">{bao}</p>}
        </section>

        {k && dem && ai.chu && <PhanQuyen />}
        {k && dem && ai.chu && (<>
          <section className={the + ' p-4'}>
            <h3 className="font-semibold mb-2">Dữ liệu trên máy chủ</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {Object.entries(dem.dem).sort((a, b) => b[1] - a[1]).map(([kho, n]) => (
                <div key={kho} className="rounded-lg border border-gray-100 dark:border-gray-800 p-2.5"><div className="text-xs text-gray-500">{TEN[kho.split('/').pop()!] || kho}</div><div className="text-lg font-semibold tabular-nums">{n.toLocaleString('vi-VN')}</div></div>
              ))}
            </div>
          </section>

          <section className={the + ' p-4 text-sm flex flex-wrap items-center gap-2'}>
            <span className="text-gray-600 dark:text-gray-300">Excel, PDF, thư mục hồ sơ, Google Sheet và Google Drive nạp ở một chỗ:</span>
            <Link to="/nap-du-lieu" className={nutVien}><i className="ri-upload-cloud-2-line" /> Nạp dữ liệu</Link>
          </section>
        </>)}
      </div>
    </KhungLocal>
  );
}
