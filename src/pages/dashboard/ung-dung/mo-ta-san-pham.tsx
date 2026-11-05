import KhungUngDung from './KhungUngDung';
import CongCuAI from './CongCuAI';

export default function MoTaSanPham() {
  return (
    <KhungUngDung duong="/dashboard/ung-dung/mo-ta-san-pham" tieuDe="Mô tả sản phẩm chuẩn sàn" icon="ri-price-tag-3-line"
      mo="Vài ý về sản phẩm → tiêu đề chuẩn SEO sàn, mô tả có cấu trúc, từ khoá và hashtag. Dán thẳng lên Shopee, TikTok Shop, website.">
      <CongCuAI khoa="mo-ta-san-pham" nut="Viết mô tả"
        o={[
          { id: 'ten', nhan: 'Tên sản phẩm', batBuoc: true, goiY: 'VD: Nồi chiên không dầu 5L' },
          { id: 'san', nhan: 'Đăng ở đâu', kieu: 'chon', chon: ['Shopee', 'TikTok Shop', 'Lazada', 'Website / Facebook'] },
          { id: 'dac', nhan: 'Đặc điểm, thông số, điểm mạnh', kieu: 'dai', batBuoc: true, goiY: 'Dung tích, chất liệu, bảo hành, quà tặng…' },
          { id: 'khach', nhan: 'Khách hàng mục tiêu (tuỳ chọn)', goiY: 'VD: mẹ bỉm, dân văn phòng' },
        ]}
        heThong="Bạn là chuyên viên viết nội dung sàn TMĐT Việt Nam. Chỉ dùng thông tin được cung cấp, không bịa thông số hay chứng nhận. Trả về đúng các mục: ## Tiêu đề (3 phương án, ≤120 ký tự, từ khoá chính đứng đầu), ## Mô tả (đoạn mở hấp dẫn, gạch đầu dòng lợi ích, thông số, cam kết/bảo hành nếu có), ## Từ khoá (10-15), ## Hashtag (8-10). Tuân thủ quy định sàn: không từ ngữ tuyệt đối như 'tốt nhất', 'số 1'."
        dungPrompt={(v) => `Sản phẩm: ${v.ten}\nSàn: ${v.san || 'Shopee'}\nKhách mục tiêu: ${v.khach || '(không nêu)'}\nĐặc điểm:\n${v.dac}`} />
    </KhungUngDung>
  );
}
