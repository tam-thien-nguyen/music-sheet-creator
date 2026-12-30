# Đưa app lên mạng

Dành cho chủ app. Làm một lần, theo đúng thứ tự. Lý do của từng lớp khoá nằm ở phần Bảo mật của [ARCHITECTURE.md](ARCHITECTURE.md).

Cần có: tài khoản Cloudflare đã gắn một tên miền, và Docker Desktop đang mở. Không cần thẻ thanh toán.

Dưới đây viết `example.com` thay cho tên miền gốc của bạn, kể cả khi trang sẽ nằm ở `app.example.com`. Chứng chỉ miễn phí của Cloudflare chỉ có cho một tầng dưới tên miền gốc. Mọi lệnh chạy ở thư mục gốc của project.

## Lần đầu

1. **Đặt mật khẩu của trang.** Mở file `.env`, sửa dòng `APP_PASSWORD=`. Ít nhất 12 ký tự, chỉ dùng chữ, số, khoảng trắng và gạch nối. Bạn bè dùng chung mật khẩu này.

2. **Tạo hai đường hầm.**

   ```bash
   yarn tunnels example.com
   ```

   Lệnh in ra một link. Mở link, chọn tên miền, bấm **Authorize**. Phần còn lại tự chạy, và khoá được ghi vào `.env` và `.env.online`. Không gửi hai file này cho ai.

3. **Mở đường hầm.** Mỗi lệnh ở một terminal riêng:

   ```bash
   yarn youtube
   yarn transcriber
   ```

   Mỗi bên phải có dòng `Registered tunnel connection`, và hai dòng `ĐẠT` ở trên nó. Có dòng `HỎNG` thì dừng lại.

4. **Đưa trang lên.**

   ```bash
   yarn workspace @music-sheet-creator/worker wrangler login
   yarn online
   ```

   Sau đó `sheet-piano` hiện ra ở **Workers & Pages** của Cloudflare.

5. **Gắn địa chỉ**, ví dụ `app.example.com`: bấm `sheet-piano`, mở tab **Domains**, bấm **Add Domain**. Không tạo ở trang DNS, vì Cloudflare tự tạo bản ghi và chứng chỉ. Hai dòng **Worker URL** để tắt.

6. **Bắt buộc dùng https**: mở tên miền gốc, vào **SSL/TLS > Edge Certificates**, bật **Always Use HTTPS**. Nếu không, mật khẩu có thể đi qua mạng mà không được mã hoá.

7. **Thử.** Mở địa chỉ đó trên điện thoại, tắt wifi, nhập mật khẩu, rồi gửi một file nhạc.

## Sau đó

- **Tự lên bản mới mỗi lần push.** Trong Cloudflare, mở **Workers & Pages > sheet-piano > Settings > Builds > Connect**, chọn repo này và nhánh `main`:

  | Ô | Giá trị |
  | --- | --- |
  | Root directory | `apps/worker` |
  | Build command | `yarn install --immutable && yarn workspace @music-sheet-creator/web build` |
  | Deploy command | `npx wrangler deploy` |

- **Đổi mật khẩu**: sửa `APP_PASSWORD` trong **Settings > Variables and Secrets** của Worker. Mọi người phải nhập lại. File `.env` chỉ đổi trên máy này.
- **Thêm NAS cho phần YouTube**: chép dòng `YOUTUBE_TUNNEL` từ `.env` của máy này sang `.env` trên NAS, chép thư mục `services/youtube` mới sang, rồi dựng lại project. Hai máy phải có cùng `YOUTUBE_KEY` và chạy cùng một bản. Chạy lại phép thử (`trial.py`) trước, và xem lại log sau lần khởi động lại NAS đầu tiên.

## Khi hỏng

| Trang báo | Xem ở đâu |
| --- | --- |
| Máy viết sheet đang tắt hoặc đang bận | Mac có đang ngủ không, `yarn transcriber` có chạy không |
| Máy lấy nhạc từ YouTube đang tắt | log của `yarn youtube`. `Không lấy được tiếng từ YouTube` nghĩa là yt-dlp đã cũ: nâng số phiên bản trong `services/youtube/Dockerfile` |
| YouTube đang tạm chặn | chờ vài giờ, và gửi file trong lúc đó |
| Trang chưa sẵn sàng | `APP_PASSWORD` của Worker trống hoặc ngắn hơn 12 ký tự |

Muốn đóng đường vào nhà ngay: tắt Docker. Muốn bỏ hẳn: xoá hai đường hầm trong **Networks > Tunnels** của Cloudflare.
