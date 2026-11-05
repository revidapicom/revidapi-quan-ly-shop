# RevidAPI Quản lý Shop — bán hàng, kho, nhân sự và văn phòng 3D

Bộ quản lý shop chạy ngay trên trình duyệt của bạn, dữ liệu lưu trên máy (IndexedDB). Có công cụ AI bán hàng chạy qua [RevidAPI](https://revidapi.com).

![Văn phòng 3D](docs/van-phong-3d.jpg)

## Có gì
- **Bán hàng:** đơn hàng, báo giá, kho hàng, nhập đơn từ Excel
- **Tiền & báo cáo:** thu chi, công nợ, doanh thu, lãi gộp, tồn kho
- **Khách hàng:** CRM (khách, cơ hội, việc cần làm)
- **Nhân sự & việc:** nhân viên (người và AI), công việc, luồng duyệt, lịch họp
- **Văn phòng 3D** (three.js): cả công ty trên một mặt sàn. Bấm vào một người để xem họ đang làm gì, đang chờ duyệt hay đang rảnh.
- **Công cụ AI** (cần API key RevidAPI): mô tả sản phẩm, trả lời đánh giá, kịch bản live, viết marketing, tạo ảnh/video

![Tổng quan](docs/tong-quan.jpg)

## Chạy
```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # bản tĩnh ở dist/, mở được trên mọi web server
```
Lần mở đầu tiên app tự nạp dữ liệu mẫu (một tiệm bánh) để bạn xem thử ngay. Muốn dùng AI thì bấm **API key** ở góc trên và dán key [RevidAPI](https://revidapi.com).

Muốn bot trả lời khách trên Zalo/Facebook/Telegram rồi đổ khách về đây, cài thêm [revidapi-kenh-chat](https://github.com/Revidapi-com/revidapi-kenh-chat), rồi bấm **Kết nối**.

## Giấy phép
MIT
