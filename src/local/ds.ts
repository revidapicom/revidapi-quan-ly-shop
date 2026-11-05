import { UNG_DUNG } from '../lib/ung-dung';

/** Ứng dụng chạy được hoàn toàn trên máy khách: dữ liệu ở trình duyệt, AI qua API key. */
export const ID_LOCAL = ['bao-cao', 'don-hang', 'kho-hang', 'thu-chi', 'nhan-su', 'dieu-hanh', 'cong-viec', 'luong-viec', 'van-phong-3d', 'lich', 'duyet-don', 'hop-chat', 'tai-lieu', 'lich-hop', 'crm', 'doanh-thu', 'tinh-gia', 'bao-gia', 'mo-ta-san-pham', 'tra-loi-danh-gia', 'kich-ban-live', 'viet-marketing', 'cham-soc-khach', 'lich-dang-bai', 'tao-anh-video'];
/** Trang chỉ có ở bản máy khách, không nằm trong UNG_DUNG của web. */
const RIENG: Record<string, { ten: string; ngan: string; icon: string }> = {
  'cham-soc-khach': { ten: 'Chăm sóc & remarketing', ngan: 'Nhắn lại khách cũ, khách hỏi chưa mua', icon: 'ri-heart-pulse-line' },
  'lich-dang-bai': { ten: 'Lịch đăng bài', ngan: 'AI lên bài cả tuần, tự đăng Fanpage', icon: 'ri-calendar-schedule-line' },
  'tao-anh-video': { ten: 'Tạo ảnh & video', ngan: 'Ảnh bài đăng, video ngắn', icon: 'ri-image-2-line' },
};
export const UNG_LOCAL = ID_LOCAL.map((id) => {
  const u = UNG_DUNG.find((x) => x.id === id) ?? ({ ...UNG_DUNG.find((x) => x.id === 'viet-marketing')!, id, ...RIENG[id], mo: RIENG[id].ngan });
  return { ...u, duongLocal: '/' + id, ten: id === 'chatbot' ? 'Chatbot' : u.ten };
});
export type UngLocal = (typeof UNG_LOCAL)[number];

/** Nhóm cho thanh bên và ô module ở trang chủ — chia theo việc của chủ shop, như menu KiotViet/Sapo. */
/** Thanh bên gọn: 5 việc chính của chủ shop. 25/10/2026 bỏ nhóm "Khác" — chủ web muốn ít mà chạy tốt; trang cũ vẫn mở được qua đường dẫn. */
export const NHOM_LOCAL: { id: string; ten: string; mo: string; icon: string; nen: string; ids: string[] }[] = [
  { id: 'ban', ten: 'Bán hàng', mo: 'Đơn, báo giá, kho', icon: 'ri-shopping-cart-2-line', nen: 'linear-gradient(135deg,#22c55e,#15803d)', ids: ['don-hang', 'bao-gia', 'kho-hang'] },
  { id: 'khach', ten: 'Khách hàng', mo: 'Danh bạ, hộp chat, chăm sóc lại', icon: 'ri-contacts-book-2-line', nen: 'linear-gradient(135deg,#38bdf8,#2563eb)', ids: ['crm', 'hop-chat', 'cham-soc-khach'] },
  { id: 'marketing', ten: 'Marketing', mo: 'Lịch đăng bài AI, ảnh', icon: 'ri-megaphone-line', nen: 'linear-gradient(135deg,#f43f5e,#be123c)', ids: ['lich-dang-bai', 'tao-anh-video'] },
  { id: 'tien', ten: 'Tiền & báo cáo', mo: 'Thu chi, công nợ, báo cáo', icon: 'ri-wallet-3-line', nen: 'linear-gradient(135deg,#f472b6,#db2777)', ids: ['thu-chi', 'bao-cao'] },
  { id: 'nguoi', ten: 'Nhân sự & việc', mo: 'Nhân viên, lương, công việc', icon: 'ri-team-line', nen: 'linear-gradient(135deg,#60a5fa,#4f46e5)', ids: ['nhan-su', 'cong-viec', 'dieu-hanh'] },
];
export const AI_ID = new Set(['mo-ta-san-pham', 'tra-loi-danh-gia', 'kich-ban-live', 'viet-marketing', 'cham-soc-khach', 'lich-dang-bai', 'tao-anh-video']);
export const layUng = (id: string) => UNG_LOCAL.find((u) => u.id === id)!;
