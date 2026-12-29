# AGENTS.md — Quy tắc dự án "BA CHA CON"

## 1. Thông tin chung & Nền tảng
- **Tên game**: BA CHA CON
- **Thể loại**: 3D mô phỏng đời sống gia đình, giáo dục, hài nhẹ.
- **Đối tượng**: Phụ huynh và con từ khoảng 10 tuổi.
- **Thông điệp**: Chơi không phải kẻ thù của học; người lớn phải làm gương.
- **Công nghệ (đã điều chỉnh theo môi trường máy hiện tại của người dùng)**:
  - **Web 3D Offline (Three.js / WebGL ES Modules + HTML5/CSS3 + Web Audio)** chạy trên nền **Node.js v26 / Python 3.13** có sẵn trên máy (không cần quyền Admin/UAC).
  - Hỗ trợ **Android màn hình ngang (Landscape)**, một người chơi, **100% không cần mạng (Offline PWA + cấu hình Capacitor xuất APK)**.
  - Hỗ trợ nạp mô hình 3D của người dùng (`.fbx` / `.glb`) từ `Assets/Art/Models/`.
- **Nguyên tắc hỗ trợ người dùng**: Người dùng không biết lập trình. Cung cấp tệp chạy một chạm (`CHAY_GAME.bat`) và hướng dẫn từng bước rõ ràng.

## 2. Quy tắc bắt buộc
1. **Không yêu cầu cài đặt cần quyền Admin**: Chỉ dùng công cụ đã có sẵn trên máy (`Node.js`, `Python`, trình duyệt) và thư viện mã nguồn mở miễn phí lưu cục bộ trong dự án để chạy 100% offline.
2. **Tách dữ liệu khỏi mã nguồn**:
   - Đọc dữ liệu từ `Assets/StreamingAssets/balance.json` và `Assets/StreamingAssets/situations.json`.
   - **Không** ghi cứng số liệu cân bằng, ngưỡng chỉ số hay lời thoại trong mã nguồn.
   - Nếu tệp JSON thiếu hoặc sai cấu trúc mẫu: **báo lỗi cụ thể** (tên tệp, trường thiếu/sai), **không tự bịa dữ liệu thay thế**.
3. **Cấu trúc thư mục chuẩn**:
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
5. **Git & Báo cáo**:
   - Dùng `git`, commit rõ ràng theo từng mốc phát triển.
   - Viết **BÁO CÁO** theo đúng 6 mục để người dùng dễ kiểm tra và chạy thử.

## 3. Danh sách 8 Mốc phát triển
1. **Mốc 1**: Kế hoạch kỹ thuật & dữ liệu chuẩn (`balance.json`, `situations.json`).
2. **Mốc 2**: Đồng hồ ngày, hệ chỉ số và quy tắc liên kết, lưu/đọc game, bài kiểm thử tự động (`node --test`).
3. **Mốc 3**: Nhà 4 phòng (`bep`, `phong_ngu`, `goc_hoc`, `san`) bằng hình khối 3D tạm, 4 nhân vật hình viên nang đi lại, chạm để chọn, camera nhìn chéo từ trên.
4. **Mốc 4**: Đọc `situations.json`, hộp lựa chọn 7 cách xử lý, áp tác động, trang nhật ký của con cuối ngày.
5. **Mốc 5**: Mẹ đi tuần với vùng nhìn 3D và tiếng bước chân; chơi lén, bị bắt, xin phép.
6. **Mốc 6**: Mini-game nấu mâm cơm (chọn nguyên liệu đủ 4 nhóm chất, không canh lửa, không bấm theo nhịp).
7. **Mốc 7**: Cơ chế nạp mô hình FBX/GLB của người dùng thay hình tạm, gắn chuyển động; chế độ tối ưu cho máy Android tầm trung.
8. **Mốc 8**: Đóng gói chạy Offline trên Android (PWA màn hình ngang + bộ khung Capacitor xuất APK) và tệp mở nhanh 1 chạm trên máy tính.

## 4. Mẫu BÁO CÁO
1. Đã làm gì
2. Tệp đã tạo
3. Cách chạy thử từng bước
4. Lỗi còn lại
5. Chỗ dữ liệu hoặc thiết kế chưa rõ
6. Việc chưa kiểm chứng được
