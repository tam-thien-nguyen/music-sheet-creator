# Music sheet creator

Web app làm sheet piano từ link YouTube, file nhạc hoặc video. Kết quả là một file PDF. Đọc [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) trước khi viết code: kiểu dữ liệu, ranh giới module và lý do của từng quyết định đều nằm ở đó.

## Đang ở đâu

Chưa có code. Các bước nằm ở cuối tài liệu thiết kế.

- **Làm trước**: bước 3 (`packages/score`) và bước 4 (web với dữ liệu mẫu). Hai bước này không cần tài khoản hay NAS.
- **Cần người dùng cho bước 2**: tài khoản Hugging Face đã xác nhận email và trên 30 ngày, và một lần thử lấy tiếng YouTube trên NAS. Họ tự đăng nhập và tự thao tác trên NAS, Claude chỉ đưa từng bước.

## Đã chốt, không đổi nếu người dùng chưa đồng ý

- Không tốn thêm tiền, không nhập thẻ.
- Không phụ thuộc vào Mac. Mac chỉ là một máy dự phòng.
- Không lưu nhạc hay sheet trên server.
- Giữ cả hai AI: SheetSage2 cho mọi bài, thêm Transkun khi bản thu chỉ có piano.
- Không lập nhiều tài khoản Hugging Face để cộng lượt.

## Quy tắc code

- TypeScript trong Yarn workspaces, giống project `karaoke` (`../karaoke` trên máy này). Chỉ `services/transcriber` là Python.
- `Score` là bản nhạc duy nhất. ABC, hai format và PDF đều tính ra từ nó, không lưu riêng.
- `packages/score` chỉ có hàm thuần, không biết đến mạng hay React.
- Component chỉ hiển thị. Gọi server và trạng thái nằm ở `page.tsx` và `lib/`.
- Server chỉ trả mã lỗi. Web tự viết câu báo lỗi.

## Bảo mật

- Repo đang public. Không commit key, mật khẩu, file `.env`, file nhạc hay sheet của bài có bản quyền.
- Khi cần token hay mật khẩu, chỉ cho người dùng chỗ nhập. Không bảo họ dán vào chat.
- Email commit của repo này là địa chỉ noreply của GitHub, đặt trong git config của repo. Không xoá, để email riêng không bị lộ.

## Quy trình

- Mỗi bước có test cho phần logic, được chạy thử thật, rồi mới commit.
- Claude không bao giờ push. Người dùng tự push. Commit trên máy thì hỏi trước.
- Hỏi trước khi tải model hoặc gói lớn, nói rõ nguồn và dung lượng.

## Thư mục `prototype/`

Các script thử nghiệm, chỉ có trên máy này, git bỏ qua. Dùng để tham khảo, không chép nguyên vào app.

| Chỗ | Có gì |
| --- | --- |
| `samples/` | hai ảnh mẫu của format 1 và format 2 mà người dùng muốn |
| `real/in.abc` | kết quả SheetSage2 của bài thử (piano độc tấu, 90 giây) |
| `real/build.mjs` | ABC thành `Score`, vẽ sheet, tạo PDF |
| `tk/` | Transkun: `align.py`, `grid.py`, `hands.py`, `write.py` chạy theo thứ tự đó, từ trong thư mục `tk/` |
| `tk/song/` | kết quả của bài thử, có cả PDF hai tay |
| `tk/test/` | đoạn nhạc tự tạo có đáp án đúng, dùng được cho test |
| `diagram/` | `make.py` rồi `en.py` tạo hai trang HTML của sơ đồ trong `docs/`, in ra PDF bằng Chrome |

Ba ô nhịp lạ và chỗ bắt đầu, kết thúc `8va` của bài thử được chỉnh bằng tay, chưa phải thuật toán.

Lỗi đã gặp, đừng để lặp lại:

- abcjs đổi `b` và `#` trong tên hợp âm thành ♭ và ♯. Font của PDF không có hai ký tự này nên `Bb` in ra thành `B`. Đổi lại thành `b` và `#` trước khi tạo PDF, và có test cho việc đó.
- Tên bài trên PDF lệch sang phải một chút.
- Nốt lướt nhanh bị gom thành cụm nốt. Viết chúng thành nốt hoa mỹ (`grace`).
