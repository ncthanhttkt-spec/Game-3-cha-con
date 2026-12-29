# Kế hoạch kỹ thuật — BA CHA CON (Mốc 1)

## 1. Thông số nền tảng & Công nghệ
- **Engine**: Unity bản **LTS** (ví dụ Unity 6 LTS hoặc 2022.3 LTS), **URP (Universal Render Pipeline)**.
- **Ngôn ngữ**: C#.
- **Nền tảng đích**: Android, **màn hình ngang (Landscape)**, 1 người chơi, **100% offline** (không cần mạng).
- **Góc nhìn**: Camera nhìn chéo từ trên xuống (góc nghiêng ~45–55°), bám theo nhân vật `ba`.

## 2. Cấu trúc thư mục Unity chuẩn
- `Assets/Scripts/Core/` — Đồng hồ ngày, hệ chỉ số & quy tắc liên kết, đọc/kiểm tra JSON, lưu/đọc game, cấu hình giới tính hai con.
- `Assets/Scripts/Characters/` — Điều khiển `ba`, AI `me` đi tuần (vùng nhìn + tiếng bước chân), trạng thái `anh` và `ut`.
- `Assets/Scripts/UI/` — HUD thời gian/chỉ số, hộp lựa chọn 7 cách xử lý, nhật ký cuối ngày, màn hình báo lỗi JSON.
- `Assets/Scripts/MiniGames/` — Mini-game nấu mâm cơm.
- `Assets/Data/` — Lớp mô hình dữ liệu ánh xạ từ JSON.
- `Assets/Art/` — Mô hình 3D (hình khối tạm ở Mốc 3–6, thay FBX ở Mốc 7), vật liệu, âm thanh.
- `Assets/Scenes/` — Cảnh game chính.
- `Assets/StreamingAssets/` — Chứa `balance.json` và `situations.json` chính thức khi triển khai.

## 3. Thiết kế các hệ thống chính

### 3.1. Vòng chơi & Đồng hồ ngày
- 1 ngày gồm 4 buổi: `sang`, `chieu`, `toi`, `dem` (tổng 8–12 phút thật/ngày, đọc từ `balance.json`).
- Ba không thể làm mọi việc cùng lúc: mỗi hành động/tình huống tiêu tốn thời gian hoặc gắn với buổi phù hợp.
- Kết thúc `dem` → chuyển sang màn hình **Trang nhật ký của con** → sang ngày mới (không có màn "thua").

### 3.2. Hệ chỉ số (0–100) & Quy tắc liên kết
- **Mỗi con (`anh`, `ut`)**: `no`, `tinh_tao`, `tien_bo`, `vui`.
- **Chỉ số chung**: `gan_ket`, `niem_tin_me`.
- **Chỉ số của `ba`**: `kien_nhan`, `them_game`.
- **Quy tắc liên kết** (ngưỡng đọc từ `balance.json`):
  - `tinh_tao < 30`: hiệu quả tăng `tien_bo` khi học giảm còn một nửa.
  - `vui < 30`: con trì hoãn, phản ứng lại khi bị nhắc.
  - `no` thấp: dễ cáu (giảm `kien_nhan` hoặc tăng phản ứng).
  - `kien_nhan == 0`: chỉ còn lựa chọn `ra_lenh` (quát).
  - `them_game` cao: `ba` mất tập trung.
  - `gan_ket` cao: con tự giác hơn.
  - Thất hứa: trừ nặng `niem_tin_me`.

### 3.3. Giới tính hai con (`anh`, `ut`) — Thiết kế để đổi được, không ghi cứng
- Trong dữ liệu và mã nguồn chỉ dùng mã cố định `anh` (con đầu 14 tuổi) và `ut` (con nhỏ 6 tuổi).
- Giới tính (`nam` / `nu` / `chua_chot`) được lưu như cấu hình trong tệp lưu game và hồ sơ nhân vật, **không ghi cứng** vào logic hay lời thoại.
- Lời thoại/nhật ký có thể dùng đại từ thay thế hoặc biến thể theo cấu hình giới tính; phần hình ảnh (Mốc 7) gắn mô hình FBX tương ứng theo cấu hình.

### 3.4. Mẹ đi tuần, chơi lén & xin phép (Mốc 5)
- `me` di chuyển tuần tra qua các phòng (`bep`, `phong_ngu`, `goc_hoc`, `san`) bằng `NavMesh`.
- Có **vùng nhìn** (khoảng cách + góc nhìn) và **tiếng bước chân báo trước** khi tới gần.
- Khi `ba` chọn `choi_len` mà bị `me` phát hiện → bị bắt (hài hước, mất `niem_tin_me`, ảnh hưởng tới `anh` ở các ngày sau).
- `xin_phep`: thương lượng công khai với `me` trước khi chơi/làm việc riêng.

### 3.5. Mini-game nấu mâm cơm (Mốc 6)
- **Cơ chế**: Chọn nguyên liệu cho đủ các nhóm chất (ví dụ: tinh bột, đạm, rau/chất xơ, canh/trái cây) để hoàn thành mâm cơm gia đình.
- **Ràng buộc thiết kế**: **Không canh lửa**, **không bấm theo nhịp**. Phù hợp thao tác chạm đơn giản trên màn hình ngang Android cho cả phụ huynh và trẻ từ 10 tuổi.

## 4. Tách dữ liệu & Xử lý lỗi JSON
- Toàn bộ số liệu cân bằng đọc từ `Assets/StreamingAssets/balance.json`.
- Toàn bộ tình huống, lời thoại, 7 cách xử lý (`ra_lenh`, `giai_thich`, `thoa_thuan`, `lam_cung`, `nhuong_bo`, `choi_len`, `xin_phep`) đọc từ `Assets/StreamingAssets/situations.json`.
- Nếu tệp thiếu hoặc sai cấu trúc: **dừng luồng nạp dữ liệu và hiển thị thông báo lỗi cụ thể** (tên tệp, tên trường thiếu hoặc sai kiểu), **không tự bịa dữ liệu thay thế**.

## 5. Lộ trình 8 Mốc
1. **Mốc 1**: Kế hoạch kỹ thuật, danh sách cài đặt, cấu trúc mẫu JSON. *(Chưa viết mã)*
2. **Mốc 2**: Đồng hồ ngày, hệ chỉ số & quy tắc liên kết, lưu/đọc game, kiểm thử tự động.
3. **Mốc 3**: Nhà 4 phòng (`bep`, `phong_ngu`, `goc_hoc`, `san`) bằng hình khối tạm, 4 nhân vật viên nang đi lại, chạm để chọn.
4. **Mốc 4**: Đọc `situations.json`, hộp lựa chọn, áp tác động, nhật ký cuối ngày.
5. **Mốc 5**: `me` đi tuần (vùng nhìn + tiếng bước chân), `choi_len`, bị bắt, `xin_phep`.
6. **Mốc 6**: Mini-game nấu mâm cơm (chọn nguyên liệu đủ nhóm chất).
7. **Mốc 7**: Thay hình tạm bằng mô hình FBX của người dùng, gắn chuyển động, tối ưu cho Android tầm trung.
8. **Mốc 8**: Xuất APK Android.
