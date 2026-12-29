# AGENTS.md — Quy tắc dự án "BA CHA CON"

## 1. Thông tin chung & Nền tảng
- **Tên game**: BA CHA CON
- **Thể loại**: 3D mô phỏng đời sống gia đình, giáo dục, hài nhẹ.
- **Đối tượng**: Phụ huynh và con từ khoảng 10 tuổi.
- **Thông điệp**: Chơi không phải kẻ thù của học; người lớn phải làm gương.
- **Công nghệ**: Unity bản **LTS**, **URP** (Universal Render Pipeline), **C#**, nền tảng **Android**, **màn hình ngang (Landscape)**, một người chơi, **không cần mạng (offline)**.
- **Nguyên tắc hỗ trợ người dùng**: Người dùng không biết lập trình. Mọi thao tác trong Unity Editor phải hướng dẫn từng bước rõ ràng hoặc cung cấp Editor script để tự động hóa.

## 2. Quy tắc bắt buộc
1. **Kiểm tra môi trường trước khi viết mã**: Xác minh phiên bản Unity LTS đang cài đặt trước khi tạo dự án hoặc viết C#.
2. **Tách dữ liệu khỏi mã nguồn**:
   - Đọc dữ liệu từ `Assets/StreamingAssets/balance.json` và `Assets/StreamingAssets/situations.json`.
   - **Không** ghi cứng số liệu cân bằng, ngưỡng chỉ số hay lời thoại trong mã C#.
   - Nếu tệp JSON thiếu hoặc sai cấu trúc mẫu: **báo lỗi cụ thể** (tên tệp, trường thiếu/sai), **không tự bịa dữ liệu thay thế**.
3. **Cấu trúc thư mục chuẩn trong Unity**:
   - `Assets/Scripts/Core`
   - `Assets/Scripts/Characters`
   - `Assets/Scripts/UI`
   - `Assets/Scripts/MiniGames`
   - `Assets/Data`
   - `Assets/Art`
   - `Assets/Scenes`
   - `Assets/StreamingAssets` (chứa `balance.json`, `situations.json`)
4. **Quản lý gói & tệp**:
   - Không cài gói trả phí.
   - Không xóa tệp khi chưa hỏi người dùng.
5. **Git & Quy trình mốc**:
   - Dùng `git`, commit sau mỗi mốc hoàn thành.
   - Xong mỗi mốc thì **dừng lại**, viết **BÁO CÁO** theo đúng 6 mục và chờ người dùng chạy thử / duyệt trước khi sang mốc tiếp theo.

## 3. Danh sách 8 Mốc phát triển
1. **Mốc 1**: Lập kế hoạch kỹ thuật, liệt kê việc cần cài đặt. Chưa viết mã.
2. **Mốc 2**: Đồng hồ ngày, hệ chỉ số và quy tắc liên kết, lưu/đọc game, bài kiểm thử tự động.
3. **Mốc 3**: Nhà 4 phòng bằng hình khối tạm, 4 nhân vật hình viên nang đi lại, chạm để chọn.
4. **Mốc 4**: Đọc `situations.json`, hộp lựa chọn, áp tác động, nhật ký cuối ngày.
5. **Mốc 5**: Mẹ đi tuần với vùng nhìn và tiếng bước chân; chơi lén, bị bắt, xin phép.
6. **Mốc 6**: Một mini-game nấu mâm cơm.
7. **Mốc 7**: Thay hình tạm bằng mô hình FBX của người dùng, gắn chuyển động; tối ưu cho máy Android tầm trung.
8. **Mốc 8**: Xuất APK.

## 4. Mẫu BÁO CÁO sau mỗi mốc
1. Đã làm gì
2. Tệp đã tạo
3. Cách chạy thử từng bước
4. Lỗi còn lại
5. Chỗ dữ liệu hoặc thiết kế chưa rõ
6. Việc chưa kiểm chứng được
