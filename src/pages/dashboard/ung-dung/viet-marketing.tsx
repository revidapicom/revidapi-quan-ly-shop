import { useState } from 'react';
import KhungUngDung from './KhungUngDung';
import CongCuAI, { type O } from './CongCuAI';

/** Gộp các việc viết nội dung marketing vào một trang: chọn việc → điền ô → AI viết. */
const VIEC: { id: string; ten: string; nut: string; o: O[]; heThong: string; dungPrompt: (v: Record<string, string>) => string }[] = [
  { id: 'viet-quang-cao', ten: 'Quảng cáo FB/TikTok', nut: 'Viết quảng cáo',
    o: [
          { id: 'sp', nhan: 'Sản phẩm (tên – giá – điểm mạnh)', kieu: 'dai', batBuoc: true, goiY: 'Nồi chiên 6L – 1.290k – không dầu, bảo hành 2 năm' },
          { id: 'kh', nhan: 'Khách hàng nhắm tới', goiY: 'VD: mẹ bỉm 25-35 tuổi ở thành phố' },
          { id: 'kenh', nhan: 'Nền tảng', kieu: 'chon', chon: ['Facebook Ads', 'TikTok Ads', 'Cả hai'] },
          { id: 'kh2', nhan: 'Ưu đãi đang có (tuỳ chọn)', goiY: 'VD: freeship, giảm 15% tuần này' },
        ],
    heThong: "Bạn là người viết quảng cáo hiệu suất cho shop Việt Nam. Viết 5 mẫu quảng cáo, mỗi mẫu một góc khác nhau (nỗi đau, lợi ích, so sánh, bằng chứng xã hội, khan hiếm có thật). Mỗi mẫu: ### Góc, Tiêu đề (≤40 ký tự), Nội dung chính (≤125 ký tự cho Facebook; câu hook 3 giây + lời thoại 15 giây cho TikTok), CTA. Cuối cùng: bảng gợi ý chạy thử A/B. Chỉ dùng ưu đãi được nêu; không hứa công dụng y tế, không dùng từ tuyệt đối (nhất, số 1, 100%), không bịa số liệu — để tránh bị nền tảng từ chối.",
    dungPrompt: (v) => `Nền tảng: ${v.kenh || 'Facebook Ads'}\nKhách hàng: ${v.kh || '(không nêu)'}\nƯu đãi: ${v.kh2 || 'không có'}\nSản phẩm:\n${v.sp}` },
  { id: 'kich-ban-video', ten: 'Kịch bản video ngắn', nut: 'Viết kịch bản',
    o: [
          { id: 'cd', nhan: 'Chủ đề / sản phẩm', kieu: 'dai', batBuoc: true, goiY: 'VD: 3 mẹo bảo quản rau tươi lâu' },
          { id: 'tg', nhan: 'Thời lượng', kieu: 'chon', chon: ['15 giây', '30 giây', '60 giây'] },
          { id: 'kieu', nhan: 'Kiểu video', kieu: 'chon', chon: ['Mẹo / kiến thức', 'Review sản phẩm', 'Kể chuyện', 'Trước – sau'] },
          { id: 'so', nhan: 'Số phương án', kieu: 'chon', chon: ['1', '3'] },
        ],
    heThong: "Bạn là biên kịch video ngắn tiếng Việt. Với mỗi phương án: ### Phương án N, 3 câu hook 3 giây để chọn, rồi bảng (Giây | Hình ảnh | Lời thoại | Chữ trên màn), kết bằng CTA. Câu ngắn, nói như người thật, nhịp nhanh. Cuối cùng: caption + 5 hashtag. Không bịa số liệu, không hứa công dụng y tế.",
    dungPrompt: (v) => `Thời lượng: ${v.tg || '30 giây'}\nKiểu: ${v.kieu || 'Mẹo / kiến thức'}\nSố phương án: ${v.so || '1'}\nChủ đề:\n${v.cd}` },
  { id: 'dang-nhieu-noi', ten: 'Một bài nhiều nơi', nut: 'Viết các bản',
    o: [
          { id: 'nd', nhan: 'Nội dung gốc (ý chính, bài dài hoặc link đã chép)', kieu: 'dai', batBuoc: true, goiY: 'VD: shop khai trương chi nhánh 2, giảm 20% 3 ngày đầu' },
          { id: 'noi', nhan: 'Đăng ở đâu', goiY: 'Mặc định: Facebook, TikTok, Instagram, Zalo OA' },
          { id: 'giong', nhan: 'Giọng', kieu: 'chon', chon: ['Thân thiện', 'Chuyên nghiệp', 'Trẻ trung, vui'] },
        ],
    heThong: "Bạn là biên tập mạng xã hội Việt Nam. Viết lại nội dung thành bản riêng cho từng nền tảng được yêu cầu, mỗi bản một mục ### Tên nền tảng. Facebook: 80-150 chữ, xuống dòng dễ đọc, 1 câu hỏi kéo bình luận. TikTok: caption ≤150 ký tự + 4 hashtag. Instagram: câu đầu cuốn, 8 hashtag cuối. Zalo OA: ngắn, lịch sự, 1 nút hành động. LinkedIn: chuyên nghiệp, có bài học. Threads: ≤500 ký tự, giọng trò chuyện. Giữ đúng sự thật trong nội dung gốc, không thêm ưu đãi hay số liệu.",
    dungPrompt: (v) => `Nền tảng: ${v.noi || 'Facebook, TikTok, Instagram, Zalo OA'}\nGiọng: ${v.giong || 'Thân thiện'}\nNội dung gốc:\n${v.nd}` },
  { id: 'carousel', ten: 'Bài carousel', nut: 'Viết carousel',
    o: [
      { id: 'cd', nhan: 'Chủ đề, nội dung hoặc bài viết gốc', kieu: 'dai', batBuoc: true, goiY: 'VD: 5 lỗi khi chọn kem chống nắng' },
      { id: 'so', nhan: 'Số slide', kieu: 'chon', chon: ['6', '8', '10'] },
      { id: 'kenh', nhan: 'Đăng ở', kieu: 'chon', chon: ['Instagram / Facebook (1:1)', 'TikTok (9:16)'] },
    ],
    heThong: "Bạn là biên tập carousel mạng xã hội tiếng Việt. Viết từng slide dạng ### Slide N gồm: Tiêu đề (≤8 chữ), Chữ phụ (≤20 chữ), Mô tả ảnh (một câu tiếng Anh để dán vào công cụ tạo ảnh, không chứa chữ trong ảnh). Slide 1 là câu móc giữ người xem, slide cuối là kêu gọi lưu/chia sẻ. Cuối cùng: caption + 5 hashtag. Không bịa số liệu.",
    dungPrompt: (v) => `Số slide: ${v.so || '6'}\nĐăng ở: ${v.kenh || 'Instagram / Facebook (1:1)'}\nNội dung:\n${v.cd}` },
  { id: 'de-xuat', ten: 'Thư chào hàng / đề xuất', nut: 'Viết đề xuất',
    o: [
      { id: 'kh', nhan: 'Gửi cho ai (khách, công ty, nhu cầu của họ)', kieu: 'dai', batBuoc: true, goiY: 'VD: Công ty May Hoà Phát cần 500 áo đồng phục trước Tết' },
      { id: 'sp', nhan: 'Bạn đề xuất gì (sản phẩm, giá, điều kiện)', kieu: 'dai', batBuoc: true, goiY: 'Áo polo cá sấu in logo, 135k/áo, giao 15 ngày' },
      { id: 'kieu', nhan: 'Dạng', kieu: 'chon', chon: ['Email chào hàng ngắn', 'Đề xuất đầy đủ (kèm báo giá)', 'Tin nhắn Zalo'] },
    ],
    heThong: "Bạn là người viết đề xuất bán hàng B2B Việt Nam. Bám nhu cầu của khách trước, rồi giải pháp, rồi giá và điều kiện, rồi bước tiếp theo rõ ràng (hẹn gọi, gửi mẫu). Đề xuất đầy đủ gồm: ## Hiểu nhu cầu, ## Giải pháp, ## Báo giá (bảng), ## Thời gian & điều kiện, ## Vì sao chọn chúng tôi, ## Bước tiếp theo. Email ngắn ≤150 chữ kèm 3 tiêu đề thư để chọn. Chỉ dùng giá và điều kiện được nêu, không bịa.",
    dungPrompt: (v) => `Dạng: ${v.kieu || 'Email chào hàng ngắn'}\nKhách hàng:\n${v.kh}\nĐề xuất:\n${v.sp}` },
];

export default function VietMarketing() {
  const [chon, setChon] = useState(() => {
    const v = new URLSearchParams(window.location.search).get('viec');
    return VIEC.some((x) => x.id === v) ? v! : VIEC[0].id;
  });
  const viec = VIEC.find((x) => x.id === chon)!;
  return (
    <KhungUngDung duong="/dashboard/ung-dung/viet-marketing" tieuDe="Viết marketing" icon="ri-megaphone-line"
      mo="Quảng cáo Facebook/TikTok, kịch bản video ngắn, carousel, đăng nhiều nơi, thư chào hàng — chọn việc, điền vài ô, AI viết.">
      <div className="mb-4 flex flex-wrap gap-2">
        {VIEC.map((x) => (
          <button key={x.id} onClick={() => setChon(x.id)}
            className={`px-3 py-1.5 rounded-full text-sm border ${x.id === chon ? 'bg-[#2f9e44] border-[#2f9e44] text-white' : 'border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200'}`}>
            {x.ten}
          </button>
        ))}
      </div>
      <CongCuAI key={viec.id} khoa={viec.id} nut={viec.nut} o={viec.o} heThong={viec.heThong} dungPrompt={viec.dungPrompt} />
    </KhungUngDung>
  );
}
