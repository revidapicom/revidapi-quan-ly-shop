import KhungUngDung from './KhungUngDung';
import CongCuAI from './CongCuAI';

export default function TraLoiDanhGia() {
  return (
    <KhungUngDung duong="/dashboard/ung-dung/tra-loi-danh-gia" tieuDe="Trả lời đánh giá" icon="ri-star-smile-line"
      mo="Dán đánh giá khách trên Shopee, TikTok Shop, Google Maps — AI soạn câu trả lời đúng giọng shop, khéo xử lý đánh giá xấu.">
      <CongCuAI khoa="tra-loi-danh-gia" nut="Soạn câu trả lời"
        o={[
          { id: 'shop', nhan: 'Tên shop', goiY: 'VD: Mộc Store' },
          { id: 'giong', nhan: 'Giọng shop', kieu: 'chon', chon: ['Thân thiện, gần gũi', 'Lịch sự, chuyên nghiệp', 'Trẻ trung, vui vẻ'] },
          { id: 'uuDai', nhan: 'Ưu đãi có thể tặng (tuỳ chọn)', goiY: 'VD: mã giảm 10% đơn sau' },
          { id: 'dg', nhan: 'Đánh giá của khách (mỗi đánh giá một đoạn, cách nhau dòng trống)', kieu: 'dai', batBuoc: true, goiY: '1 sao — giao chậm, hộp móp…' },
        ]}
        heThong="Bạn là chăm sóc khách hàng của một shop online Việt Nam. Viết câu trả lời công khai cho từng đánh giá: ngắn (2-4 câu), xưng hô phù hợp, cảm ơn cụ thể. Đánh giá xấu: xin lỗi chân thành, không đổ lỗi khách, nêu cách xử lý, mời nhắn riêng. Không hứa điều shop chưa nói. Trình bày: mỗi đánh giá một mục '### Đánh giá N' kèm câu trả lời."
        dungPrompt={(v) => `Shop: ${v.shop || '(không nêu)'}\nGiọng: ${v.giong || 'Thân thiện, gần gũi'}\nƯu đãi được phép tặng: ${v.uuDai || 'không có'}\n\nCác đánh giá:\n${v.dg}`} />
    </KhungUngDung>
  );
}
