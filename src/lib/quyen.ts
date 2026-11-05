import { docKetNoi } from './dong-bo';

/**
 * Bộ phận nào thấy mục nào trên menu. Chỉ để gọn giao diện — chặn thật nằm ở máy chủ Kênh Chat
 * (kenh-chat/quyen.mjs): nhân viên chỉ kéo về được dữ liệu bộ phận mình, ghi ngoài quyền bị bỏ.
 */
const CHUNG = ['cong-viec', 'duyet-don', 'lich-hop', 'tai-lieu'];
const AI = ['mo-ta-san-pham', 'tra-loi-danh-gia', 'kich-ban-live'];
export const BO_PHAN: Record<string, { ten: string; menu: string[]; moTa: string }> = {
  banHang: { ten: 'Bán hàng', moTa: 'Đơn, báo giá, khách, hộp chat · không thấy giá vốn, sổ quỹ, lương', menu: ['don-hang', 'bao-gia', 'crm', 'hop-chat', 'chatbot', 'kho-hang', ...AI, ...CHUNG] },
  kho: { ten: 'Kho', moTa: 'Hàng hoá, nhập/xuất kho, xem đơn cần giao', menu: ['kho-hang', 'don-hang', ...CHUNG] },
  keToan: { ten: 'Kế toán', moTa: 'Sổ quỹ, công nợ, báo cáo, lãi, bảng lương', menu: ['bao-cao', 'doanh-thu', 'thu-chi', 'don-hang', 'kho-hang', 'tinh-gia', 'nhan-su', ...CHUNG] },
  marketing: { ten: 'Marketing', moTa: 'Khách, hộp chat, chatbot, nội dung AI · không thấy giá vốn, đơn, tiền', menu: ['crm', 'hop-chat', 'chatbot', 'kho-hang', ...AI, ...CHUNG] },
  nhanSu: { ten: 'Nhân sự', moTa: 'Hồ sơ, chấm công, lương, đơn từ', menu: ['nhan-su', ...CHUNG] },
};

export type Toi = { chu: boolean; ten: string; boPhan: string; tenBoPhan: string };
export function toi(): Toi {
  const k = docKetNoi();
  if (!k || k.vai !== 'nv') return { chu: true, ten: k?.ten || 'Chủ', boPhan: '', tenBoPhan: 'Toàn quyền' };
  return { chu: false, ten: k.ten || 'Nhân viên', boPhan: k.boPhan || '', tenBoPhan: BO_PHAN[k.boPhan || '']?.ten || 'Chưa phân bộ phận' };
}
/** id ứng dụng (vd 'thu-chi') hoặc '/ket-noi'. */
export function duocMo(id: string): boolean {
  const t = toi();
  if (t.chu || id === '' || id === 'ket-noi') return true;
  return (BO_PHAN[t.boPhan]?.menu || CHUNG).includes(id);
}
