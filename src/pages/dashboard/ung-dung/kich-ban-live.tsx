import KhungUngDung from './KhungUngDung';
import CongCuAI from './CongCuAI';

export default function KichBanLive() {
  return (
    <KhungUngDung duong="/dashboard/ung-dung/kich-ban-live" tieuDe="Kịch bản livestream" icon="ri-live-line"
      mo="Danh sách sản phẩm + thời lượng → kịch bản live theo phút: mở màn giữ chân, giới thiệu, chốt đơn, mini game, câu trả lời bình luận hay gặp.">
      <CongCuAI khoa="kich-ban-live" nut="Viết kịch bản"
        o={[
          { id: 'sp', nhan: 'Sản phẩm sẽ bán (mỗi dòng: tên – giá – điểm mạnh)', kieu: 'dai', batBuoc: true, goiY: 'Son lì – 159k – lâu trôi 8 tiếng' },
          { id: 'tg', nhan: 'Thời lượng', kieu: 'chon', chon: ['30 phút', '60 phút', '90 phút', '120 phút'] },
          { id: 'kenh', nhan: 'Nền tảng', kieu: 'chon', chon: ['TikTok Live', 'Facebook Live', 'Shopee Live'] },
          { id: 'kh', nhan: 'Khuyến mãi trong live (tuỳ chọn)', goiY: 'VD: freeship, mua 2 tặng 1 trong 10 phút đầu' },
        ]}
        heThong="Bạn là đạo diễn livestream bán hàng Việt Nam. Viết kịch bản dạng bảng theo mốc thời gian (Phút | Việc làm | Lời thoại mẫu). Có: 3 phút mở màn giữ chân, giới thiệu từng sản phẩm, các đợt chốt đơn tạo khan hiếm có thật (chỉ dùng khuyến mãi được nêu), mini game tương tác, nhắc thả tim/chia sẻ. Cuối cùng: 8 câu bình luận hay gặp và cách trả lời. Thứ tự sản phẩm: mở bằng món dễ mua giá thấp để kéo đơn, món chủ lực ở giữa lúc đông người, món giá cao sau khi đã có đơn. Mỗi sản phẩm có 2 câu chốt khác nhau. Tránh từ dễ bị nền tảng phạt (rẻ nhất, số 1, cam kết khỏi, 100%). Không hứa công dụng y tế, không bịa số liệu."
        dungPrompt={(v) => `Nền tảng: ${v.kenh || 'TikTok Live'}\nThời lượng: ${v.tg || '30 phút'}\nKhuyến mãi: ${v.kh || 'không có'}\nSản phẩm:\n${v.sp}`} />
    </KhungUngDung>
  );
}
