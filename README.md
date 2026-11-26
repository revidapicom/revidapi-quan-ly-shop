# RevidAPI Quản lý Shop

Bộ quản lý shop chạy trên trình duyệt: đơn hàng, kho, khách hàng, thu chi, nhân sự, lịch đăng bài và văn phòng 3D. Dữ liệu nằm trên máy bạn (IndexedDB). Công cụ AI chạy qua [RevidAPI](https://revidapi.com).

> **Cần API key RevidAPI để mở app.** Key được kiểm với revidapi.com mỗi lần mở (miễn phí, không trừ credit). Không có key hợp lệ thì app dừng ở màn hình nhập key. Lấy key ở [revidapi.com/dashboard/api-keys](https://revidapi.com/dashboard/api-keys).

![Văn phòng 3D](docs/van-phong-3d.jpg)

## Có gì

| Nhóm | Chức năng |
|---|---|
| Bán hàng | Đơn bán hàng, báo giá & hoá đơn, kho hàng (giá vốn bình quân, sổ kho, kiểm kho), nhập đơn từ Excel |
| Khách hàng | CRM, hộp chat chung với Kênh Chat, chăm sóc khách |
| Marketing | Lịch đăng bài, tạo ảnh/video AI |
| Tiền & báo cáo | Thu chi, công nợ, doanh thu, lãi gộp, tồn kho |
| Nhân sự & việc | Nhân viên (người và AI), công việc, luồng duyệt, văn phòng 3D |
| AI (trừ credit) | Mô tả sản phẩm, trả lời đánh giá, kịch bản live, viết bài, tạo ảnh/video, giọng đọc |

![Đơn bán hàng](docs/images/04-don-hang.png)

![Kho hàng](docs/images/05-kho.png)

## Chạy nhanh

Cần Node.js 20 trở lên.

```bash
git clone https://github.com/revidapicom/revidapi-quan-ly-shop.git
cd revidapi-quan-ly-shop
npm install
npm run dev
```

Mở http://localhost:5173, dán API key RevidAPI, bấm **Mở app**. Lần đầu app tự nạp dữ liệu mẫu của một tiệm bánh để bạn xem thử.

![Cần API key](docs/images/01-can-key.png)

Hướng dẫn đầy đủ (cài lên máy chủ, nối Kênh Chat, nhân viên đăng nhập, gỡ lỗi): [docs/CAI-DAT.md](docs/CAI-DAT.md).

## Vì sao bắt buộc key

Mọi lệnh AI, giọng đọc, ảnh và video đi thẳng tới `https://revidapi.com/v1`. Địa chỉ này viết cứng trong mã, không đổi được bằng biến môi trường. Key chỉ lưu trong trình duyệt của máy đang dùng và chỉ gửi tới revidapi.com.

Chỉ các nút có nhãn **AI** mới trừ credit. Ghi đơn, nhập kho, xem báo cáo không tốn gì.

## Dùng chung với Kênh Chat

[revidapi-kenh-chat](https://github.com/revidapicom/revidapi-kenh-chat) là bot trả lời khách trên Zalo, Fanpage, Telegram và website. Nối hai app với nhau thì khách và đơn từ bot đổ về đây, nhân viên đăng nhập bằng tài khoản chủ cấp mà không cần key riêng.

## Giấy phép

MIT
