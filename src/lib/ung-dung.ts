/**
 * Danh mục "Ứng dụng AI" (17–18/10/2026, học z.ai: chọn VIỆC trước, không bắt khách
 * tự nghĩ prompt). Mỗi ứng dụng là một trong ba loại:
 *
 * - `trang`:    chạy ngay trong dashboard (route riêng), gọi /v1 bằng phiên đăng nhập.
 * - `che-do`:   mở ô chat ở đúng chế độ (Làm web, Slide…) — xem lib/che-do.ts.
 * - `tu-cai`:   chạy trên VPS/máy của khách bằng một lệnh (chatbot Zalo/Fanpage…),
 *               vì cần chạy 24/7 và giữ token/phiên đăng nhập của chính khách.
 *
 * Mọi ứng dụng đều tính tiền như chat thường: theo token thật, không phí riêng.
 */
import { streamChat, type Msg } from './chat-api';
import { layKhoaTaiKhoan } from './tts-studio-api';

export type LoaiUngDung = 'trang' | 'che-do' | 'tu-cai';
export type NhomViec = 'tai-lieu' | 'noi-dung' | 'video' | 'ban-hang' | 'chatbot';

export const NHOM_VIEC: { id: NhomViec; ten: string }[] = [
  { id: 'tai-lieu', ten: 'Tài liệu & dữ liệu' },
  { id: 'ban-hang', ten: 'Bán hàng & mạng xã hội' },
  { id: 'chatbot', ten: 'Chatbot' },
  { id: 'noi-dung', ten: 'Nội dung' },
  { id: 'video', ten: 'Video, ảnh & giọng' },
];

export type UngDung = {
  id: string;
  ten: string;
  mo: string;               // một câu: làm được gì
  ngan: string;             // mô tả 1 dòng cho thẻ trong danh mục
  icon: string;
  nhom: NhomViec;
  loai: LoaiUngDung;
  den: string;              // route trong dashboard
  vd: string[];             // ví dụ việc cụ thể
  moi?: boolean;
  vps?: string;             // nhóm trong Trợ lý & Skill để chạy tự động trên VPS khách
  con?: string;             // thuộc bộ nào (id): không có thẻ riêng ở danh mục, mở qua thanh tab của bộ
  the?: string;             // id ảnh minh hoạ thẻ (mặc định = id)
};

export const UNG_DUNG: UngDung[] = [
  // ---- Tài liệu & dữ liệu
  {
    id: 'hoi-tai-lieu', vps: 'tudong', ngan: 'Hỏi đáp PDF, Word — trả lời kèm trang', ten: 'Hỏi tài liệu', icon: 'ri-file-search-line', nhom: 'tai-lieu', loai: 'trang',
    den: '/dashboard/ung-dung/hoi-tai-lieu', moi: true,
    mo: 'Tải PDF, Word lên rồi hỏi. AI trả lời kèm trích dẫn trang, không đọc nguyên tệp nên rẻ.',
    vd: ['Hợp đồng này phạt chậm thanh toán bao nhiêu?', 'Quy trình nghỉ phép trong sổ tay nhân viên', 'Tra thông số trong catalogue 300 trang'],
  },
  {
    id: 'trich-xuat', vps: 'vanphong', ngan: 'Hoá đơn, CV, hợp đồng → bảng Excel', ten: 'Trích xuất dữ liệu', icon: 'ri-table-line', nhom: 'tai-lieu', loai: 'trang',
    den: '/dashboard/ung-dung/trich-xuat', moi: true,
    mo: 'Hoá đơn, CV, hợp đồng, danh thiếp (PDF, ảnh, chữ) → bảng dữ liệu, tải Excel/CSV.',
    vd: ['50 hoá đơn → bảng Excel', 'Lọc CV: tên, SĐT, kinh nghiệm', 'Ảnh danh thiếp → danh bạ'],
  },
  {
    id: 'bien-ban', ngan: 'Ghi âm cuộc họp → biên bản, việc cần làm', ten: 'Biên bản cuộc họp', icon: 'ri-mic-2-line', nhom: 'tai-lieu', loai: 'trang',
    den: '/dashboard/ung-dung/bien-ban', moi: true,
    mo: 'Ghi âm/video cuộc họp, bài giảng → chép lời, tóm tắt, việc cần làm, người phụ trách.',
    vd: ['Biên bản họp giao ban', 'Tóm tắt buổi phỏng vấn', 'Ghi chú bài giảng 1 giờ'],
  },
  {
    id: 'phan-tich', vps: 'vanphong', ngan: 'CSV doanh thu → phát hiện, biểu đồ', ten: 'Phân tích dữ liệu', icon: 'ri-line-chart-line', nhom: 'tai-lieu', loai: 'che-do',
    den: '/dashboard/chat?che-do=data',
    mo: 'Thả tệp CSV doanh thu, đơn hàng → phát hiện chính, biểu đồ, việc nên làm.',
    vd: ['Tháng nào bán tốt nhất?', 'Chi nhánh nào tụt?', 'Sản phẩm nên đẩy'],
  },
  // ---- Bán hàng & mạng xã hội
  // 21/10/2026: chủ web chê 14 thẻ rời. Các màn cùng một phần mềm gộp thành bộ —
  // thẻ bộ mở trang tổng, các màn con hiện thanh tab chung (KhungUngDung).
  {
    id: 'quan-ly-shop', the: 'don-hang', ngan: 'Đơn bán, kho, khách CRM, sổ quỹ, báo cáo — một phần mềm', ten: 'Quản lý shop', icon: 'ri-store-2-line', nhom: 'ban-hang', loai: 'trang',
    den: '/dashboard/ung-dung/quan-ly-shop', moi: true,
    mo: 'Phần mềm bán hàng chạy trong trình duyệt hoặc trên máy bạn: bán tại quầy, kho, khách hàng, thu chi, báo cáo, báo giá.',
    vd: ['Bán hàng tại quầy', 'Nhập kho, kiểm kho', 'Ai đang nợ tiền?'],
  },
  {
    id: 'viet-ban-hang', the: 'mo-ta-san-pham', ngan: 'Mô tả sản phẩm, trả lời đánh giá, kịch bản livestream', ten: 'Viết nội dung bán hàng', icon: 'ri-quill-pen-line', nhom: 'ban-hang', loai: 'trang',
    den: '/dashboard/ung-dung/viet-ban-hang', moi: true,
    mo: 'AI viết chữ cho người bán: mô tả chuẩn sàn, trả lời đánh giá khéo, kịch bản live theo phút.',
    vd: ['Mô tả nồi chiên cho Shopee', 'Trả lời đánh giá 1 sao', 'Kịch bản live 60 phút'],
  },
  {
    id: 'crm', con: 'quan-ly-shop', ngan: 'Danh bạ khách, cơ hội kéo thả, việc cần làm', ten: 'CRM khách hàng', icon: 'ri-contacts-book-2-line', nhom: 'ban-hang', loai: 'trang',
    den: '/dashboard/ung-dung/crm', moi: true,
    mo: 'Quản lý khách và cơ hội bán ngay trong trình duyệt: dán tin nhắn để AI tạo liên hệ, tóm tắt, gợi ý bước tiếp, soạn tin.',
    vd: ['Dán tin Zalo của khách để tạo liên hệ', 'Kéo cơ hội sang Báo giá', 'Soạn tin nhắc khách chốt đơn'],
  },
  {
    id: 'bao-cao', con: 'quan-ly-shop', ngan: 'Doanh thu, lãi, đơn huỷ, tồn kho trong ngày', ten: 'Tổng quan bán hàng', icon: 'ri-dashboard-3-line', nhom: 'ban-hang', loai: 'trang',
    den: '/dashboard/ung-dung/bao-cao', moi: true,
    mo: 'Báo cáo cuối ngày và tháng: doanh thu, lợi nhuận gộp, đơn huỷ, hàng sắp hết, khách còn nợ.',
    vd: ['Hôm nay lãi bao nhiêu?', 'Món nào bán chạy?', 'Hàng nào cần nhập?'],
  },
  {
    id: 'don-hang', con: 'quan-ly-shop', ngan: 'Bán tại quầy: giỏ hàng, khách CRM, công nợ', ten: 'Đơn bán hàng', icon: 'ri-shopping-cart-2-line', nhom: 'ban-hang', loai: 'trang',
    den: '/dashboard/ung-dung/don-hang', moi: true,
    mo: 'Tạo đơn kiểu máy POS: chọn hàng, chọn khách từ CRM, thu tiền mặt/chuyển khoản/ghi nợ — tự trừ kho, ghi sổ quỹ.',
    vd: ['Bán 2 áo cho chị Lan, ghi nợ', 'Huỷ đơn trả hàng về kho', 'Thu nợ khách'],
  },
  {
    id: 'kho-hang', con: 'quan-ly-shop', ngan: 'Hàng hoá, nhập hàng, sổ kho, kiểm kho', ten: 'Kho hàng', icon: 'ri-archive-line', nhom: 'ban-hang', loai: 'trang',
    den: '/dashboard/ung-dung/kho-hang', moi: true,
    mo: 'Danh mục hàng, nhập hàng tính giá vốn bình quân, sổ kho từng mã, kiểm kho và xuất huỷ.',
    vd: ['Nhập 50 áo giá 70k', 'Xem lịch sử xuất nhập một mã', 'Cân bằng kho cuối tháng'],
  },
  {
    id: 'thu-chi', con: 'quan-ly-shop', ngan: 'Sổ quỹ đầu/cuối kỳ, công nợ khách', ten: 'Thu chi & công nợ', icon: 'ri-wallet-3-line', nhom: 'ban-hang', loai: 'trang',
    den: '/dashboard/ung-dung/thu-chi', moi: true,
    mo: 'Sổ quỹ: tồn cuối = tồn đầu + thu − chi theo kỳ; chi theo hạng mục; báo cáo công nợ từng khách.',
    vd: ['Ghi chi quảng cáo 800k', 'Tháng này chi gì nhiều nhất?', 'Ai đang nợ nhiều nhất?'],
  },
  {
    id: 'nhan-su', con: 'quan-ly-shop', ngan: 'Hồ sơ nhân viên, chấm công tháng, bảng lương', ten: 'Nhân sự & lương', icon: 'ri-team-line', nhom: 'ban-hang', loai: 'trang',
    den: '/dashboard/ung-dung/nhan-su', moi: true,
    mo: 'Chấm công bằng một cú bấm, lương tự tính theo công và tăng ca, trả lương ghi phiếu chi vào Thu chi; trợ lý HR viết quy chế, tin tuyển dụng.',
    vd: ['Chấm công cả công ty hôm nay', 'Tính lương tháng này', 'Viết tin tuyển nhân viên bán hàng'],
  },
  {
    id: 'dieu-hanh', con: 'quan-ly-shop', ngan: 'Bot trưởng đọc toàn công ty, báo cáo, giao việc', ten: 'Trợ lý điều hành', icon: 'ri-user-star-line', nhom: 'ban-hang', loai: 'trang',
    den: '/dashboard/ung-dung/dieu-hanh', moi: true,
    mo: 'Đọc CRM, bán hàng, kho, thu chi, nhân sự, công việc, chat, tài liệu nội bộ; báo cáo sáng, phân công, kế hoạch marketing, bài đăng.',
    vd: ['Báo cáo sáng nay', 'Phân công việc quá hạn', 'Kế hoạch marketing tuần'],
  },
  {
    id: 'van-phong-3d', con: 'quan-ly-shop', ngan: 'Sàn văn phòng 3D: ai đang làm, AI đang làm gì', ten: 'Văn phòng 3D', icon: 'ri-building-4-line', nhom: 'ban-hang', loai: 'trang',
    den: '/dashboard/ung-dung/van-phong-3d', moi: true,
    mo: 'Mỗi phòng ban một khu, mỗi người một bàn; đèn trên đầu theo trạng thái công việc thật. Bấm vào người để xem việc đang làm, chờ duyệt, đã xong.',
    vd: ['Ai đang rảnh?', 'AI Bán hàng đang làm gì?'],
  },
  {
    id: 'luong-viec', con: 'quan-ly-shop', ngan: 'Ai giao cho ai, AI duyệt chưa, tốn bao nhiêu lượt', ten: 'Luồng việc', icon: 'ri-flow-chart', nhom: 'ban-hang', loai: 'trang',
    den: '/dashboard/ung-dung/luong-viec', moi: true,
    mo: 'Cây giao việc theo từng mục tiêu: các bậc AI tự chia, dấu duyệt của AI Điều hành, ngân sách lượt AI, vòng lặp bị chặn.',
    vd: ['Mục tiêu tháng đến đâu rồi?', 'Việc nào AI chưa giao được?'],
  },
  {
    id: 'lich', con: 'quan-ly-shop', ngan: 'Hạn việc, họp, nghỉ phép trên một lịch', ten: 'Lịch công ty', icon: 'ri-calendar-2-line', nhom: 'ban-hang', loai: 'trang',
    den: '/dashboard/ung-dung/lich', moi: true,
    mo: 'Lưới tháng gộp hạn công việc, lịch họp, nghỉ phép và tăng ca; lọc theo phòng ban, danh sách 7 ngày tới.',
    vd: ['Tuần này ai nghỉ?', 'Hạn việc tháng này'],
  },
  {
    id: 'cong-viec', con: 'quan-ly-shop', ngan: 'Bảng việc kéo thả, giao người, hạn chót', ten: 'Công việc & dự án', icon: 'ri-task-line', nhom: 'ban-hang', loai: 'trang',
    den: '/dashboard/ung-dung/cong-viec', moi: true,
    mo: 'Kanban theo dự án, lọc theo người, cảnh báo quá hạn; AI chia mục tiêu thành việc.',
    vd: ['Chia việc mở bán Tết', 'Ai đang quá tải?'],
  },
  {
    id: 'duyet-don', con: 'quan-ly-shop', ngan: 'Nghỉ phép, tạm ứng, đề nghị chi, tăng ca', ten: 'Duyệt đơn', icon: 'ri-file-check-line', nhom: 'ban-hang', loai: 'trang',
    den: '/dashboard/ung-dung/duyet-don', moi: true,
    mo: 'Duyệt xong tự ghi chấm công và phiếu chi Thu chi.',
    vd: ['Duyệt nghỉ phép 2 ngày', 'Tạm ứng 2 triệu'],
  },
  {
    id: 'hop-chat', con: 'quan-ly-shop', ngan: 'Gom chat các kênh, giao người, AI gợi ý', ten: 'Hộp chat khách', icon: 'ri-chat-smile-3-line', nhom: 'ban-hang', loai: 'trang',
    den: '/dashboard/ung-dung/hop-chat', moi: true,
    mo: 'Hội thoại Zalo/Facebook/Telegram/website một chỗ, nối CRM, AI gợi ý câu trả lời.',
    vd: ['Gợi ý trả lời khách hỏi giá'],
  },
  {
    id: 'tai-lieu', con: 'quan-ly-shop', ngan: 'Quy trình, chính sách, SOP', ten: 'Tài liệu nội bộ', icon: 'ri-book-2-line', nhom: 'ban-hang', loai: 'trang',
    den: '/dashboard/ung-dung/tai-lieu', moi: true,
    mo: 'Wiki markdown theo thư mục, AI soạn SOP; trợ lý điều hành đọc được.',
    vd: ['Soạn quy trình đổi trả'],
  },
  {
    id: 'lich-hop', con: 'quan-ly-shop', ngan: 'Lịch họp, biên bản AI, tạo việc', ten: 'Lịch họp', icon: 'ri-calendar-event-line', nhom: 'ban-hang', loai: 'trang',
    den: '/dashboard/ung-dung/lich-hop', moi: true,
    mo: 'Lên lịch, người dự; AI viết biên bản và tạo việc sang Công việc.',
    vd: ['Viết biên bản họp tuần'],
  },
  {
    id: 'doanh-thu', con: 'quan-ly-shop', ngan: 'CSV đơn hàng → phí sàn, thuế, lãi, biểu đồ', ten: 'Ước tính doanh thu & lãi', icon: 'ri-line-chart-line', nhom: 'ban-hang', loai: 'trang',
    den: '/dashboard/ung-dung/doanh-thu', moi: true,
    mo: 'Thả tệp CSV đơn hàng Shopee, TikTok Shop, Woo: tính phí sàn, thuế, lãi; biểu đồ theo ngày, top sản phẩm; AI nhận xét.',
    vd: ['Tháng này lãi bao nhiêu sau phí Shopee?', 'Sản phẩm nào mang nhiều doanh thu nhất?', 'Ngày nào bán chạy nhất?'],
  },
  {
    id: 'tinh-gia', con: 'quan-ly-shop', ngan: 'Giá vốn + lãi mong muốn → giá niêm yết đã gánh phí sàn', ten: 'Tính giá bán', icon: 'ri-calculator-line', nhom: 'ban-hang', loai: 'trang',
    den: '/dashboard/ung-dung/tinh-gia', moi: true,
    mo: 'Nhập giá vốn, phí sàn, thuế, voucher và lãi mong muốn — ra giá niêm yết và giá gạch. Không tốn token.',
    vd: ['Bán Shopee giá bao nhiêu để lãi 30%?', 'Voucher 10% thì còn lãi không?', 'Giá gạch để hiện giảm 30%'],
  },
  {
    id: 'bao-gia', con: 'quan-ly-shop', ngan: 'Chọn khách từ CRM → in báo giá, hoá đơn PDF', ten: 'Báo giá & hoá đơn', icon: 'ri-file-list-3-line', nhom: 'ban-hang', loai: 'trang',
    den: '/dashboard/ung-dung/bao-gia', moi: true,
    mo: 'Chọn khách từ CRM, nhập hàng, in ra PDF đẹp có số tài khoản. Thông tin shop được nhớ.',
    vd: ['Làm báo giá cho khách sỉ', 'In hoá đơn bán hàng có VAT 8%', 'Báo giá kèm số tài khoản'],
  },
  {
    id: 'mo-ta-san-pham', con: 'viet-ban-hang', ngan: 'Vài ý → tiêu đề SEO, mô tả, từ khoá, hashtag', ten: 'Mô tả sản phẩm chuẩn sàn', icon: 'ri-price-tag-3-line', nhom: 'ban-hang', loai: 'trang',
    den: '/dashboard/ung-dung/mo-ta-san-pham', moi: true,
    mo: 'Viết tiêu đề và mô tả đúng chuẩn Shopee, TikTok Shop, Lazada; tránh từ ngữ sàn cấm.',
    vd: ['Viết mô tả nồi chiên cho Shopee', '3 tiêu đề SEO cho son lì', 'Hashtag TikTok cho áo thun'],
  },
  {
    id: 'tim-khach', the: 'tra-loi-danh-gia', ngan: 'Tìm khách Facebook, trả lời bình luận, inbox, chăm sóc khách', ten: 'Tìm & chăm khách', icon: 'ri-user-search-line', nhom: 'ban-hang', loai: 'trang',
    den: '/dashboard/ung-dung/tim-khach', moi: true,
    mo: 'AI soạn bài group, bình luận, tin nhắn tư vấn, chuỗi chăm sóc và kịch bản chốt sale — bạn tự đăng bằng nick mình, không lo khoá nick.',
    vd: ['Từ khoá tìm khách cho khoá học', 'Trả lời 20 bình luận hỏi giá', 'Chuỗi 5 tin Zalo cho khách mới'],
  },
  {
    id: 'tra-loi-danh-gia', con: 'viet-ban-hang', ngan: 'Dán đánh giá khách → câu trả lời khéo, đúng giọng shop', ten: 'Trả lời đánh giá', icon: 'ri-star-smile-line', nhom: 'ban-hang', loai: 'trang',
    den: '/dashboard/ung-dung/tra-loi-danh-gia', moi: true,
    mo: 'Soạn trả lời đánh giá Shopee, TikTok Shop, Google Maps — xử lý khéo đánh giá 1 sao.',
    vd: ['Trả lời đánh giá 1 sao giao chậm', 'Cảm ơn khách khen 5 sao', 'Xử lý khách chê hàng lỗi'],
  },
  {
    id: 'kich-ban-live', con: 'viet-ban-hang', ngan: 'Sản phẩm + thời lượng → kịch bản live theo phút', ten: 'Kịch bản livestream', icon: 'ri-live-line', nhom: 'ban-hang', loai: 'trang',
    den: '/dashboard/ung-dung/kich-ban-live', moi: true,
    mo: 'Kịch bản live TikTok, Facebook, Shopee theo mốc phút: mở màn, chốt đơn, mini game, trả lời bình luận.',
    vd: ['Kịch bản live 60 phút bán mỹ phẩm', 'Mở màn giữ chân 3 phút đầu', 'Câu trả lời khi khách hỏi giá'],
  },
  {
    id: 'viet-marketing', con: 'viet-ban-hang', ngan: 'Quảng cáo, kịch bản video, carousel, đăng nhiều nơi, thư chào hàng', ten: 'Viết marketing', icon: 'ri-megaphone-line', nhom: 'ban-hang', loai: 'trang',
    den: '/dashboard/ung-dung/viet-marketing', moi: true,
    mo: 'Một chỗ cho chữ marketing: 5 mẫu quảng cáo FB/TikTok chạy A/B, kịch bản TikTok/Reels theo giây, bản đăng riêng cho từng mạng xã hội.',
    vd: ['Quảng cáo nồi chiên cho mẹ bỉm', 'Video 30 giây review son', 'Thông báo khai trương đăng 4 nơi'],
  },
  {
    id: 'nghien-cuu', ngan: 'Đa kênh, video hot, giờ đăng, thị trường, nỗi đau khách', ten: 'AI Research', icon: 'ri-search-eye-line', nhom: 'ban-hang', loai: 'trang',
    den: '/dashboard/ung-dung/nghien-cuu', moi: true,
    mo: 'Gõ ngách → TikTok, YouTube, X, Google trong hôm nay/7/30 ngày: bài hot, giờ đăng, phân tích có nguồn, lịch tự chạy 8h-13h-20h.',
    vd: ['Ngách máy lọc nước đang hot không?', 'Giờ nào đăng video skincare tốt nhất?', 'Khách than gì về nồi chiên?'],
  },
  {
    id: 'ban-hang', vps: 'banhang', ngan: 'Sản phẩm bán chạy, bình luận khách, quảng cáo đối thủ', ten: 'Nghiên cứu thị trường', icon: 'ri-shopping-bag-3-line', nhom: 'ban-hang', loai: 'trang',
    den: '/dashboard/ung-dung/ban-hang', moi: true,
    mo: 'Gõ tên sản phẩm → top TikTok Shop Việt Nam: giá, đã bán, shop, khách khen/chê gì, nên bán thế nào.',
    vd: ['Son môi đang bán chạy giá bao nhiêu?', 'Đối thủ bán nồi chiên được bao nhiêu đơn?', 'Khách chê gì ở máy hút bụi mini'],
  },
  {
    id: 'binh-luan', con: 'ban-hang', vps: 'banhang', ngan: 'Bình luận TikTok/YouTube → khen, chê, câu hỏi', ten: 'Đọc bình luận khách', icon: 'ri-chat-smile-3-line', nhom: 'ban-hang', loai: 'trang',
    den: '/dashboard/ung-dung/ban-hang?che-do=binh-luan', moi: true,
    mo: 'Dán link video TikTok/YouTube → AI gom bình luận thành khen, chê, câu hỏi hay gặp, ý tưởng nội dung.',
    vd: ['Video quảng cáo bị chê gì?', 'Khách hỏi gì nhiều nhất?', 'Ý tưởng video tiếp theo'],
  },
  {
    id: 'quang-cao', con: 'ban-hang', vps: 'banhang', ngan: 'Quảng cáo TikTok đang chạy → hook, CTA', ten: 'Soi quảng cáo đối thủ', icon: 'ri-advertisement-line', nhom: 'ban-hang', loai: 'trang',
    den: '/dashboard/ung-dung/ban-hang?che-do=quang-cao', moi: true,
    mo: 'Quảng cáo TikTok đang chạy tại Việt Nam theo từ khoá → AI rút ra góc tiếp cận, câu mở đầu, CTA.',
    vd: ['Quảng cáo mỹ phẩm đang chạy', 'Mẫu hook 3 giây hiệu quả', 'Ngành nào CTR cao'],
  },
  // ---- Chatbot
  {
    id: 'chatbot', ngan: 'Một bot trả lời 24/7 trên website, Zalo, Fanpage, Telegram', ten: 'Chatbot bán hàng', icon: 'ri-message-3-line', nhom: 'chatbot', loai: 'tu-cai',
    den: '/dashboard/ung-dung/chatbot', moi: true,
    mo: 'Bot trả lời khách — hoặc nhân viên trong nhóm công ty — 24/7 trên Zalo, Zalo OA, Fanpage, Telegram bằng tài liệu của bạn.',
    vd: ['Tư vấn bán hàng ngoài giờ', 'Trả lời phí ship, đổi trả', 'Nhiều Fanpage một bot'],
  },
  {
    id: 'chatbot-web', con: 'chatbot', ngan: 'Khung chat AI trên website của bạn, dán 1 dòng mã là chạy', ten: 'Website', icon: 'ri-chat-1-line', nhom: 'chatbot', loai: 'trang',
    den: '/dashboard/ung-dung/chatbot-web', moi: true,
    mo: 'Nhập thông tin cửa hàng → nhận 1 dòng mã dán vào website (WordPress, Haravan, Ladipage…). Bot trả lời khách 24/7, chỉ nói đúng thông tin bạn đưa.',
    vd: ['Tư vấn giá, phí ship', 'Giờ mở cửa, đổi trả', 'Đưa khách sang Zalo'],
  },
  // ---- Nội dung
  {
    id: 'dang-bai', vps: 'dangbai', ngan: 'AI viết bài SEO → đăng thẳng lên WordPress', ten: 'Đăng bài website', icon: 'ri-article-line', nhom: 'noi-dung', loai: 'trang',
    den: '/dashboard/ung-dung/dang-bai', moi: true,
    mo: 'Nhập chủ đề, từ khoá → AI viết bài chuẩn SEO, xem trước, sửa, rồi đăng (hoặc lưu nháp) lên WordPress của bạn.',
    vd: ['Bài blog 1.200 chữ mỗi ngày', 'Bài giới thiệu sản phẩm', 'Tin tức ngành'],
  },
  {
    id: 'slide', vps: 'vanphong', ngan: 'Chủ đề → bộ slide 16:9, xuất PDF', ten: 'Làm slide', icon: 'ri-slideshow-line', nhom: 'noi-dung', loai: 'che-do',
    den: '/dashboard/chat?che-do=ppt',
    mo: 'Mô tả chủ đề → bộ slide 16:9 có biểu đồ, xem ngay, xuất PDF.',
    vd: ['Báo cáo quý cho ban giám đốc', 'Bài giảng 10 slide', 'Pitch deck gọi vốn'],
  },
  {
    id: 'web', vps: 'web', ngan: '18 mẫu web tiếng Việt + 20 theme WordPress theo ngành, AI sửa theo ý', ten: 'Làm web', icon: 'ri-window-line', nhom: 'noi-dung', loai: 'trang',
    den: '/dashboard/ung-dung/mau-web', moi: true,
    mo: 'Kho mẫu web nhiều ngành (đã Việt hoá) và theme WordPress miễn phí: xem trước, tải .zip chạy ngay, hoặc nhờ AI sửa tên, màu, nội dung — hay mô tả để AI làm từ đầu.',
    vd: ['Landing page khoá học', 'Trang giới thiệu quán ăn', 'Trang sự kiện có form'],
  },
  {
    id: 'full-stack', ngan: 'Công cụ nhỏ: quản lý đơn, tính giá, form', ten: 'Làm ứng dụng', icon: 'ri-code-box-line', nhom: 'noi-dung', loai: 'che-do',
    den: '/dashboard/chat?che-do=code',
    mo: 'Công cụ nhỏ chạy ngay trên trình duyệt: quản lý đơn, tính giá, form, chấm công.',
    vd: ['Quản lý đơn hàng đơn giản', 'Máy tính lãi vay', 'Bảng chấm công'],
  },
  {
    id: 'viet', vps: 'dangbai', ngan: 'Bài SEO, báo cáo, email đúng độ dài', ten: 'Viết dài', icon: 'ri-quill-pen-line', nhom: 'noi-dung', loai: 'che-do',
    den: '/dashboard/chat?che-do=viet',
    mo: 'Bài SEO, báo cáo, email, đề xuất — đúng độ dài, có cấu trúc.',
    vd: ['Bài SEO 1.500 chữ', 'Email báo giá', 'Báo cáo tuần'],
  },
  // ---- Video, ảnh & giọng (các trang đã có sẵn)
  {
    id: 'video-mau', vps: 'video', ngan: 'Link bài báo → video tin tức có giọng đọc', ten: 'Video từ mẫu', icon: 'ri-layout-masonry-line', nhom: 'video', loai: 'trang',
    den: '/dashboard/video-templates',
    mo: 'Dán link bài báo/sản phẩm → video tin tức, review có giọng đọc, phụ đề.',
    vd: ['Bản tin 40 giây', 'Video review sản phẩm', 'Video dọc TikTok'],
  },
  {
    id: 'video-ai', vps: 'video', ngan: 'Mô tả, ảnh sản phẩm → video AI', ten: 'Tạo video AI', icon: 'ri-film-line', nhom: 'video', loai: 'trang',
    den: '/dashboard/video-studio',
    mo: 'Mô tả cảnh hoặc ảnh sản phẩm → video AI (Veo, Kling…).',
    vd: ['Ảnh sản phẩm thành video quảng cáo', 'Cảnh mở đầu kênh', 'Video ngắn từ mô tả'],
  },
  {
    id: 'anh', vps: 'video', ngan: 'Banner, ảnh sản phẩm, ảnh bài viết', ten: 'Ảnh AI', icon: 'ri-image-add-line', nhom: 'video', loai: 'trang',
    den: '/dashboard/image-studio',
    mo: 'Ảnh sản phẩm, banner, ảnh bài viết từ mô tả.',
    vd: ['Banner khuyến mãi', 'Ảnh minh hoạ bài blog', 'Ảnh sản phẩm nền trắng'],
  },
  {
    id: 'giong', ngan: 'Văn bản → giọng đọc tiếng Việt', ten: 'Giọng đọc & lồng tiếng', icon: 'ri-mic-line', nhom: 'video', loai: 'trang',
    den: '/dashboard/tts',
    mo: 'Văn bản hoặc phụ đề → giọng đọc tiếng Việt tự nhiên, nhiều giọng vùng miền.',
    vd: ['Thuyết minh video', 'Sách nói', 'Lời chào tổng đài'],
  },
];

/** Gọi một endpoint /v1 bằng API key của chính tài khoản (đọc từ hồ sơ). */
export async function goiV1<T = unknown>(duong: string, than: unknown): Promise<T> {
  const khoa = await layKhoaTaiKhoan();
  const r = await fetch('https://revidapi.com' + duong, {
    method: 'POST', headers: { 'x-api-key': khoa, 'Content-Type': 'application/json' }, body: JSON.stringify(than),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((j as { error?: { message?: string } })?.error?.message || `Lỗi ${r.status}`);
  return j as T;
}

/** Gọi AI một lượt, trả nguyên câu trả lời (dùng lại streamChat để đi đúng phiên đăng nhập). */
export async function hoiAI(model: string, messages: Msg[], signal?: AbortSignal,
                            moiManh?: (chuDenGio: string) => void): Promise<string> {
  let ra = '';
  await streamChat(model, messages, (d) => { ra += d; moiManh?.(ra); }, signal);
  return ra.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
}

/** Lấy đối tượng JSON đầu tiên trong câu trả lời AI (bỏ ```json). Trả null nếu không có. */
export function docJson(s: string): Record<string, string> | null {
  const m = /\{[\s\S]*\}/.exec(s.replace(/```json|```/g, ''));
  if (!m) return null;
  try {
    const o = JSON.parse(m[0]);
    return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v)]));
  } catch { return null; }
}

/** Kết quả chép lời lồng nhiều tầng (job → response → response); tìm chuỗi text dài nhất. */
export function timChu(o: unknown): string {
  // Kết quả chép lời lồng vài tầng (job → response → response); tìm chuỗi "text" dài nhất.
  let tot = '';
  const di = (x: unknown) => {
    if (!x || typeof x !== 'object') return;
    for (const [k, v] of Object.entries(x as Record<string, unknown>)) {
      if (typeof v === 'string' && /^(text|transcript|transcription)$/i.test(k) && v.length > tot.length) tot = v;
      else if (typeof v === 'object') di(v);
    }
  };
  di(o);
  return tot;
}
