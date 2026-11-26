import { StrictMode, Suspense, lazy, useState } from 'react';
import { napMau, dangTrong } from '../lib/du-lieu-mau';
import { createRoot } from 'react-dom/client';
import { HashRouter, BrowserRouter, Routes, Route, Link } from 'react-router-dom';
import '../index.css';
import CongKhoa from './CongKhoa';
import KhungLocal from './KhungLocal';
import { NHOM_LOCAL, AI_ID, layUng } from './ds';
import { batDongBo, docKetNoi, tuNoi } from '../lib/dong-bo';
import { duocMo, toi } from '../lib/quyen';
import KetNoi from './KetNoi';
import NapDuLieu from './NapDuLieu';
const BoNao = lazy(() => import('./BoNao'));
import CongTy3D from '../pages/dashboard/ung-dung/cong-ty-3d';
import { TongQuanERP } from '../pages/dashboard/ung-dung/bao-cao';

/** Cài bản mới khi tab cũ còn mở thì tên tệp trang đã đổi: tải lại một lần thay vì để trang trắng. */
const nap = (f: () => Promise<{ default: React.ComponentType }>) => lazy(() => f().then((m) => {
  try { sessionStorage.removeItem('da-tai-lai'); } catch { /* bỏ qua */ }
  return m;
}, (e) => {
  try { if (!sessionStorage.getItem('da-tai-lai')) { sessionStorage.setItem('da-tai-lai', '1'); location.reload(); return new Promise<never>(() => {}); } } catch { /* bỏ qua */ }
  throw e;
}));

const TRANG: Record<string, React.LazyExoticComponent<React.ComponentType>> = {
  'bao-cao': nap(() => import('../pages/dashboard/ung-dung/bao-cao')),
  'don-hang': nap(() => import('../pages/dashboard/ung-dung/don-hang')),
  'kho-hang': nap(() => import('../pages/dashboard/ung-dung/kho-hang')),
  'thu-chi': nap(() => import('../pages/dashboard/ung-dung/thu-chi')),
  'nhan-su': nap(() => import('../pages/dashboard/ung-dung/nhan-su')),
  'dieu-hanh': nap(() => import('../pages/dashboard/ung-dung/dieu-hanh')),
  'cong-viec': nap(() => import('../pages/dashboard/ung-dung/cong-viec')),
  'van-phong-3d': nap(() => import('../pages/dashboard/ung-dung/van-phong-3d')),
  'luong-viec': nap(() => import('../pages/dashboard/ung-dung/luong-viec')),
  'lich': nap(() => import('../pages/dashboard/ung-dung/lich')),
  'duyet-don': nap(() => import('../pages/dashboard/ung-dung/duyet-don')),
  'hop-chat': nap(() => import('./HopChat')),
  'tai-lieu': nap(() => import('../pages/dashboard/ung-dung/tai-lieu')),
  'lich-hop': nap(() => import('../pages/dashboard/ung-dung/lich-hop')),
  chatbot: nap(() => import('./HopChat')),   // trùng Hộp chat: nối kênh + bật bot đã nằm ở đó
  crm: nap(() => import('../pages/dashboard/ung-dung/crm')),
  'doanh-thu': nap(() => import('../pages/dashboard/ung-dung/doanh-thu')),
  'tinh-gia': nap(() => import('../pages/dashboard/ung-dung/tinh-gia')),
  'bao-gia': nap(() => import('../pages/dashboard/ung-dung/bao-gia')),
  'mo-ta-san-pham': nap(() => import('../pages/dashboard/ung-dung/mo-ta-san-pham')),
  'tra-loi-danh-gia': nap(() => import('../pages/dashboard/ung-dung/tra-loi-danh-gia')),
  'kich-ban-live': nap(() => import('../pages/dashboard/ung-dung/kich-ban-live')),
  'viet-marketing': nap(() => import('../pages/dashboard/ung-dung/viet-marketing')),
  'cham-soc-khach': nap(() => import('./ChamSocKhach')),
  'lich-dang-bai': nap(() => import('./LichDangBai')),
  'tao-anh-video': nap(() => import('./TaoAnhVideo')),
};

// Bản dùng thử chỉ là bản phát trên revidapi.com; máy khách và VPS riêng (IP/tên miền của khách) là bản thật.
const LA_DEMO = /(^|\.)revidapi\.com$/.test(location.hostname);

function TrangChu() {
  const [bao, setBao] = useState('');
  const [k, setK] = useState(0);
  const nap = async () => { setBao('Đang nạp…'); try { setBao('Đã nạp: ' + await napMau() + '. Mở từng phân hệ để xem.'); setK(k + 1); } catch (e) { setBao(e instanceof Error ? e.message : 'Lỗi'); } };
  return (
    <KhungLocal duong="/" tieuDe="">
      <section className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-50">Tổng quan cửa hàng</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">{LA_DEMO ? 'Bản dùng thử trên web · dữ liệu nằm trong trình duyệt của bạn' : 'Chạy trên máy bạn · dữ liệu không rời máy'}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {toi().chu && <button type="button" onClick={() => void nap()} className="h-9 px-3.5 rounded-lg bg-[#2f9e44] hover:bg-[#278a3a] text-white text-sm font-medium"><i className="ri-magic-line mr-1" />Nạp dữ liệu mẫu</button>}
          {LA_DEMO && <a href="#cai" onClick={(e) => { e.preventDefault(); document.getElementById('cai')?.scrollIntoView({ behavior: 'smooth' }); }} className="h-9 px-3.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm font-medium inline-flex items-center"><i className="ri-download-2-line mr-1" />Cài về máy</a>}
        </div>
        {bao && <p className="w-full text-sm bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 rounded-lg px-3 py-2" role="status">{bao}</p>}
      </section>
      {duocMo('bao-cao') ? <TongQuanERP key={k} duong={(id) => '/' + id} />
        : <p className="rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-4 text-sm text-gray-600 dark:text-gray-300">Xin chào {toi().ten} · bộ phận {toi().tenBoPhan}. Các mục bên dưới là phần việc của bộ phận bạn.</p>}
      <h2 className="mt-8 mb-3 font-semibold text-gray-900 dark:text-gray-50">Phân hệ</h2>
      <CongTy3D nhom={NHOM_LOCAL.map((n) => ({ ...n, ds: n.ids.filter(duocMo).map((id) => { const u = layUng(id); return { id, ten: u.ten + (AI_ID.has(id) ? ' · AI' : ''), ngan: u.ngan, icon: u.icon, den: u.duongLocal }; }) })).filter((n) => n.ds.length)} />
      {LA_DEMO && (
        <section id="cai" className="mt-8 rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 p-6 grid md:grid-cols-3 gap-5">
          <div className="md:col-span-3">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Mang bộ công cụ về máy bạn</h2>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Bản trên máy giống hệt bản này, chạy ở địa chỉ riêng 127.0.0.1 — dữ liệu khách hàng nằm trên máy bạn, dùng được khi mất mạng.</p>
          </div>
          {[
            ['ri-user-add-line', 'Đăng nhập RevidAPI', 'Tạo tài khoản miễn phí, vào Ứng dụng AI → tab Bán hàng.'],
            ['ri-download-2-line', 'Cài từ Dashboard', 'Sau khi đăng nhập, mục "Chạy trên máy bạn" hướng dẫn cài cho macOS, Linux và Windows.'],
            ['ri-database-2-line', 'Chuyển dữ liệu', 'Dùng thử ở đây rồi? Bấm Sao lưu trong CRM, sang bản máy bấm Nhập.'],
          ].map(([ic, t, m], k) => (
            <div key={t} className="flex gap-3">
              <span className="w-9 h-9 shrink-0 rounded-full bg-[#2f9e44] text-white grid place-items-center text-sm font-semibold">{k + 1}</span>
              <div><div className="font-medium text-gray-900 dark:text-gray-100"><i className={`${ic} mr-1 text-[#2f9e44]`} />{t}</div><div className="text-sm text-gray-500 dark:text-gray-400">{m}</div></div>
            </div>
          ))}
          <a href="https://revidapi.com/dashboard/ung-dung?nhom=ban-hang" className="md:col-span-3 justify-self-start px-4 py-2 rounded-lg bg-[#2f9e44] hover:bg-[#278a3a] text-white text-sm font-medium">Lấy lệnh cài đặt →</a>
        </section>
      )}
    </KhungLocal>
  );
}

// Chủ mở bảng trên chính máy chạy Kênh Chat: tự nối, không hỏi mật khẩu. Máy nhân viên đăng nhập ở trang Kết nối.
// Bảng do chính máy chủ Kênh Chat phát ở /bang/ thì nối về đúng máy đó.
const KENH = (import.meta.env.VITE_KENH_URL as string | undefined) || (location.pathname.startsWith('/bang') ? location.origin : 'http://127.0.0.1:8790');
void (async () => {
  const k = docKetNoi();
  // Chủ bấm "Đăng nhập tài khoản nhân viên" thì thôi tự nối cho tới khi bấm "Dùng quyền Chủ".
  let tat = false; try { tat = !!localStorage.getItem('revidapi-khong-tu-noi'); } catch { /* bỏ qua */ }
  // Bản dùng thử trên web: không nối máy chủ Kênh Chat nào (kể cả kết nối đã lưu), chỉ hiện dữ liệu mẫu tiệm bánh.
  if (LA_DEMO) {
    if (await dangTrong().catch(() => false)) { await napMau().catch(() => {}); dispatchEvent(new Event('revidapi-quyen')); location.reload(); }
    return;
  }
  // Mở lần đầu, chưa nối máy chủ nào và kho trống: nạp dữ liệu mẫu tiệm bánh để xem ngay.
  if (!k && await dangTrong().catch(() => false)) { await napMau().catch(() => {}); dispatchEvent(new Event('revidapi-quyen')); location.reload(); return; }
  if ((!k || k.vai !== 'nv') && !tat && await tuNoi(k?.url || KENH)) dispatchEvent(new Event('revidapi-quyen'));
  batDongBo();
  // Đơn Excel nhập nhầm thành huỷ: chờ lượt kéo dữ liệu đầu rồi sửa; ghi qua IDB nên tự đẩy lên máy chủ.
  setTimeout(() => void import('../lib/nhap-don-excel').then((m) => m.suaDonNhapNham()).catch(() => {}), 8000);
  setTimeout(() => void import('../lib/erp-db').then((m) => m.boNguongHangTheoDon()).catch(() => {}), 9000);
})();
// Bản web dùng đường dẫn thật (không '#') để Google/AI đọc từng trang; bản trên máy giữ '#' vì chạy file tĩnh.
// Link cũ dạng #/don-hang (kể cả /tai-app/ban-hang/#/... đã chuyển hướng sang đây) đổi sang đường dẫn thật.
const GOC_DEMO = '/dung-thu/ban-hang';
const Router = LA_DEMO ? BrowserRouter : HashRouter;
const boHash = () => { if (LA_DEMO && location.hash.startsWith('#/')) location.replace(GOC_DEMO + location.hash.slice(1)); };
boHash(); addEventListener('hashchange', boHash);
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CongKhoa boQua={LA_DEMO}>
    <Router basename={LA_DEMO ? GOC_DEMO : undefined}>
      <Suspense fallback={<div className="p-8 text-gray-500">Đang mở…</div>}>
        <Routes>
          <Route path="/" element={<TrangChu />} />
          {Object.entries(TRANG).map(([id, C]) => <Route key={id} path={'/' + id} element={<C />} />)}
          <Route path="/ket-noi" element={<KetNoi />} />
          <Route path="/nap-du-lieu" element={<NapDuLieu />} />
          <Route path="/bo-nao" element={<Suspense fallback={null}><BoNao /></Suspense>} />
          <Route path="*" element={<TrangChu />} />
        </Routes>
      </Suspense>
    </Router>
    </CongKhoa>
  </StrictMode>,
);
