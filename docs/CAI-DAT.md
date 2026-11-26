# Cài đặt Quản lý Shop

App chạy hoàn toàn trên trình duyệt. Dữ liệu (đơn, kho, khách, thu chi) lưu trong IndexedDB của trình duyệt đang dùng. Mọi lệnh AI đi qua RevidAPI.

## 0. Lấy API key RevidAPI (bắt buộc)

1. Đăng ký ở [revidapi.com](https://revidapi.com).
2. Vào [Dashboard → API key](https://revidapi.com/dashboard/api-keys), tạo key. Key có dạng `sk_...`.
3. Nên đặt trần chi tiêu theo ngày cho key.

App kiểm key bằng `GET https://revidapi.com/v1/account`. Lệnh này miễn phí. Key đúng thì app mở, key sai thì app báo lỗi và dừng ở màn hình nhập key.

> Đừng dán key vào nhóm chat, issue GitHub hay ảnh chụp màn hình. Ai có key là tiêu được credit của bạn.

## 1. Chạy trên máy (thử hoặc dùng một mình)

Cần Node.js 20 trở lên.

```bash
git clone https://github.com/revidapicom/revidapi-quan-ly-shop.git
cd revidapi-quan-ly-shop
npm install
npm run dev
```

Mở http://localhost:5173.

**Bước 1. Dán key** rồi bấm **Mở app**.

![Màn hình cần key](images/01-can-key.png)

Dán sai key thì app báo ngay:

![Key sai](images/02-key-sai.png)

**Bước 2. Xem dữ liệu mẫu.** Lần đầu app nạp sẵn dữ liệu của một tiệm bánh. Xoá hoặc sửa dần thành dữ liệu của bạn, hoặc dùng **Nạp dữ liệu** để nhập từ Excel.

![Trang chủ](images/03-trang-chu.png)

**Bước 3. Dùng hằng ngày**: ghi đơn, nhập kho, lên lịch đăng bài.

![Đơn bán hàng](images/04-don-hang.png)

![Lịch đăng bài](images/07-lich-dang-bai.png)

## 2. Cài lên máy chủ (cả nhóm cùng mở)

```bash
npm install
npm run build
```

Thư mục `dist/` là bản tĩnh. Chép lên bất kỳ web server nào (nginx, Caddy, Cloudflare Pages, hosting thường). App dùng đường dẫn dạng `#/...` nên không cần cấu hình rewrite.

Xem thử bản build trên máy: `npm run preview`.

Mỗi trình duyệt có dữ liệu riêng. Muốn nhiều người cùng thấy một kho dữ liệu thì nối Kênh Chat (mục 3).

## 3. Nối với Kênh Chat

[Kênh Chat](https://github.com/revidapicom/revidapi-kenh-chat) là bot trả lời khách trên Zalo, Fanpage, Telegram, website. Khi nối:

- Bot đọc giá, tồn kho và tài liệu từ app này.
- Tin nhắn, khách mới và đơn chốt từ chat đổ về Hộp chat, CRM, Đơn hàng.
- Nhân viên đăng nhập bằng mật khẩu chủ cấp, **không cần key riêng**. Lệnh AI của nhân viên dùng key của chủ trên máy chủ Kênh Chat.

Cách nối: bấm **Kết nối** ở góc trên.

![Kết nối](images/06-ket-noi.png)

| Trường hợp | Làm gì |
|---|---|
| Mở app trên chính máy chạy Kênh Chat | Bấm **Dùng quyền Chủ trên máy này** |
| Máy khác (nhân viên) | Nhập địa chỉ máy chủ Kênh Chat (vd `https://chat.tenmien.vn`) và mật khẩu chủ cấp ở mục Tài khoản & phân quyền |
| App chạy ở tên miền khác máy chủ Kênh Chat | Thêm tên miền của app vào biến `KENH_BANG` của Kênh Chat rồi khởi động lại Kênh Chat |

Trang **Kết nối** luôn mở được kể cả khi chưa có key, để nhân viên vào thẳng đó đăng nhập (đường dẫn `.../#/ket-noi`).

## 4. Mất mạng thì sao

Key đã kiểm đúng được nhớ 7 ngày. Trong 7 ngày đó mất mạng vẫn mở app, ghi đơn, nhập kho bình thường. Nút AI cần mạng. Có mạng lại thì app kiểm key ngầm. Key bị xoá hoặc đổi thì app khoá lại và hỏi key mới.

## 5. Gỡ lỗi

| Hiện tượng | Cách xử lý |
|---|---|
| "Key không đúng" | Key sai, đã xoá hoặc dán thiếu. Tạo key mới ở trang API key |
| "Không kết nối được revidapi.com" | Kiểm mạng. Mạng công ty chặn thì thử 4G hoặc đổi DNS 1.1.1.1 |
| Nút AI báo hết credit (402) | Nạp thêm ở revidapi.com |
| Mở `dist/index.html` bằng cách bấm đúp không chạy | Một số trình duyệt chặn IndexedDB với `file://`. Dùng `npm run preview` hoặc đưa lên web server |
| Đổi trình duyệt thì mất dữ liệu | Dữ liệu nằm trong từng trình duyệt. Dùng **Sao lưu** ở trang Kho hàng/Đơn hàng để xuất file, rồi **Nhập** ở trình duyệt mới. Hoặc nối Kênh Chat để dùng chung |
| Nhân viên không đăng nhập được | Kiểm địa chỉ máy chủ có HTTPS, mật khẩu đúng, và tên miền app đã có trong `KENH_BANG` |

## 6. Xoá key khỏi máy

Bấm **API key** ở góc trên, xoá key và lưu. Hoặc xoá dữ liệu trang web trong cài đặt trình duyệt (xoá luôn dữ liệu shop, nên sao lưu trước).
