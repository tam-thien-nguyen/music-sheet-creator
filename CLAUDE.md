# Music sheet creator

Web app làm sheet piano từ link YouTube, file nhạc hoặc video. Kết quả là một file PDF. Đọc [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) trước khi viết code: kiểu dữ liệu, ranh giới module và lý do của từng quyết định đều nằm ở đó.

## Đang ở đâu

Bước 3 (`packages/score`), bước 4 (`apps/web` với bài mẫu), bước 6 (sửa sheet) và nửa NAS của bước 2 (`services/youtube`) đã xong. Các bước nằm ở cuối tài liệu thiết kế.

- **Làm tiếp**: nửa Hugging Face của bước 2, chờ đến khoảng 29/1/2027, rồi bước 5. Phần YouTube của bước 5 không cần Hugging Face, làm trước được.
- **Cần người dùng cho bước 2**: tài khoản Hugging Face đã xác nhận email và trên 30 ngày (tạo khoảng 29/12/2026). Họ tự đăng nhập và tự thao tác trên NAS, Claude chỉ đưa từng bước.

## Đã chốt, không đổi nếu người dùng chưa đồng ý

- Không tốn thêm tiền, không nhập thẻ.
- Không phụ thuộc vào Mac. Mac chỉ là một máy dự phòng.
- Không lưu nhạc hay sheet trên server.
- Giữ cả hai AI: SheetSage2 cho mọi bài, thêm Transkun khi bản thu chỉ có piano.
- Không lập nhiều tài khoản Hugging Face để cộng lượt.
- Trên NAS, từ ngoài chỉ vào được đúng một container, và container đó không vào được file, dịch vụ hay máy nào khác. Các lớp chặn và phép thử nằm ở phần Bảo mật của tài liệu thiết kế.

@apps/web/AGENTS.md

## Quy tắc code

- TypeScript trong Yarn workspaces, giống project `karaoke` (`../karaoke` trên máy này). Chỉ `services/transcriber` là Python.
- `Score` là bản nhạc duy nhất. ABC, hai format và PDF đều tính ra từ nó, không lưu riêng.
- `packages/score` chỉ có hàm thuần, không biết đến mạng hay React.
- Component chỉ hiển thị. Gọi server và trạng thái nằm ở `page.tsx` và `lib/`.
- Server chỉ trả mã lỗi. Web tự viết câu báo lỗi.
- Chữ trên giao diện nằm trong `apps/web/lib/messages/`, đủ ba thứ tiếng Việt, Anh, Đức. Không viết chữ thẳng trong component.

## Bảo mật

- Repo đang public. Không commit key, mật khẩu, file `.env`, file nhạc hay sheet của bài có bản quyền.
- Khi cần token hay mật khẩu, chỉ cho người dùng chỗ nhập. Không bảo họ dán vào chat.
- Email commit của repo này là địa chỉ noreply của GitHub, đặt trong git config của repo. Không xoá, để email riêng không bị lộ.

## Quy trình

- Chỉ dùng `yarn`, không dùng `npm` hay `npx`.
- `yarn dev` mở trang ở `http://localhost:3000`. Trước khi commit chạy `yarn typecheck`, `yarn lint`, `yarn test` và `yarn build` ở thư mục gốc.
- Mỗi bước có test cho phần logic, được chạy thử thật, rồi mới commit.
- Claude không bao giờ push. Người dùng tự push. Commit trên máy thì hỏi trước.
- Hỏi trước khi tải model hoặc gói lớn, nói rõ nguồn và dung lượng.

## Thư mục `prototype/`

Các script thử nghiệm, chỉ có trên máy này, git bỏ qua. Dùng để tham khảo, không chép nguyên vào app.

| Chỗ | Có gì |
| --- | --- |
| `samples/` | hai ảnh mẫu của format 1 và format 2, và `web-style.png` là phong cách web mà người dùng muốn |
| `score/` | chạy `packages/score` với bài thử: `node prototype/score/view.mjs` ở thư mục gốc, ra PDF của cả hai format và số nốt khớp với bản thu |
| `real/in.abc` | kết quả SheetSage2 của bài thử (piano độc tấu, 90 giây) |
| `real/build.mjs` | ABC thành `Score`, vẽ sheet, tạo PDF |
| `tk/` | Transkun: `align.py`, `grid.py`, `hands.py`, `write.py` chạy theo thứ tự đó, từ trong thư mục `tk/` |
| `tk/song/` | kết quả của bài thử, có cả PDF hai tay |
| `tk/test/` | bản đàn máy có đáp án đúng. Giai điệu lấy từ bài thử, nên không chép vào test của repo |
| `diagram/` | `make.py` rồi `en.py` tạo hai trang HTML của sơ đồ trong `docs/`, in ra PDF bằng Chrome |

Trong `tk/`, ba ô nhịp lạ và chỗ bắt đầu, kết thúc `8va` được chỉnh bằng tay. `packages/score` tự làm được, trừ ô nhịp lạ thứ ba.

Lỗi đã gặp, đừng để lặp lại:

- abcjs đổi `b` và `#` trong tên hợp âm thành ♭ và ♯. Font của PDF không có hai ký tự này nên `Bb` in ra thành `B`. Đổi lại thành `b` và `#` trước khi tạo PDF, và có test cho việc đó.
- Tên bài trên PDF lệch sang phải, vì trang chưa nạp font của PDF lúc abcjs đo chữ.
- Nốt lướt nhanh bị gom thành cụm nốt. Viết chúng thành nốt hoa mỹ (`grace`).
