# Hướng dẫn chạy game "BA CHA CON", thay mô hình 3D & Đóng gói Android

## 1. Chạy ngay trên máy tính (1 cú nhấp đúp)
1. Mở thư mục `d:\APPGAME3CHACON`.
2. Nhấp đúp tệp **`CHAY_GAME.bat`**.
3. Trình duyệt mặc định (Chrome / Edge) sẽ tự động mở game tại `http://localhost:4173/`.
4. Khi chơi xong, đóng cửa sổ đen `BA CHA CON`.

> **Điều khiển trên máy tính:**
> - **Chạm / nhấp sàn nhà** để Ba tự tìm đường đi qua cửa giữa 4 phòng (`bep`, `goc_hoc`, `phong_ngu`, `san`).
> - **Hoặc bấm phím `WASD` / `↑ ↓ ← →`** để điều khiển trực tiếp.
> - **Chạm nhân vật hoặc đồ vật** (bàn ăn, bếp, bàn học, giường, bàn trà/bóng sân) để mở hộp tình huống & hoạt động.
> - **Chơi lén điện thoại**: bật nút *Chơi lén điện thoại*, quan sát vòng sóng bước chân và vùng nhìn hình quạt của Mẹ để bấm *Giấu máy ngay!* kịp lúc.
> - **Nấu mâm cơm**: chọn *Nấu mâm cơm gia đình* ở Bếp để mở mini-game chọn 4–5 món đủ 4 nhóm chất (tinh bột, chất đạm, rau củ, món canh — không canh lửa, không bấm theo nhịp).

---

## 2. Chạy Offline toàn màn hình ngang trên điện thoại Android (Không cần cài Android Studio)
1. Chạy `CHAY_GAME.bat` trên máy tính.
2. Xem địa chỉ Wi-Fi nội bộ hiện trong cửa sổ đen (ví dụ `http://192.168.1.10:4173/`).
3. Trên điện thoại Android kết nối **cùng mạng Wi-Fi**, mở **Chrome** và truy cập địa chỉ đó.
4. Bấm menu **⋮ (góc trên phải Chrome)** → chọn **Thêm vào màn hình chính (Install app / Add to Home screen)**.
5. Sau lần mở đầu tiên, toàn bộ mã nguồn, thư viện 3D và tệp JSON đã được lưu bộ nhớ đệm offline (`sw.js`). Bạn có thể **tắt Wi-Fi / ngắt mạng hoàn toàn** và mở biểu tượng **Ba Cha Con** chơi trực tiếp.
6. Khi mở trên điện thoại Android, game tự động bật **chế độ tối ưu máy tầm trung** (có thể bật/tắt trong nút *Cài đặt & FBX*).

---

## 3. Thay hình viên nang tạm bằng mô hình 3D `.FBX` hoặc `.GLB` của bạn (Mốc 7)
Có **2 cách** rất đơn giản:
- **Cách 1 (trực tiếp trong game)**: Bấm nút **Cài đặt & FBX** góc trên phải → ở mục *3. Thay hình viên nang tạm*, chọn tệp `.fbx` hoặc `.glb` cho từng nhân vật (`ba`, `me`, `anh`, `ut`). Hệ thống tự động căn chiều cao nhân vật và đặt chân chạm sàn.
- **Cách 2 (cố định mỗi lần mở game)**: Chép tệp `.fbx` hoặc `.glb` vào thư mục `Assets/Art/Models/`, sau đó mở tệp `Assets/Art/Models/models.json` và điền tên tệp (ví dụ `"ba": "ba_model.fbx"`).

---

## 4. Tùy chỉnh số liệu cân bằng và lời thoại tình huống
- **Số liệu, thời gian, ngưỡng chỉ số, nguyên liệu mâm cơm**: sửa tệp `Assets/StreamingAssets/balance.json`.
- **Lời thoại tình huống, 7 cách xử lý, dòng nhật ký của con**: sửa tệp `Assets/StreamingAssets/situations.json`.
- Nếu tệp JSON thiếu trường hoặc sai cú pháp, game sẽ hiện bảng báo lỗi đỏ ghi rõ **tên tệp + trường bị lỗi** (không tự bịa dữ liệu thay thế).

---

## 5. Đóng gói file cài đặt `.APK` (tùy chọn khi bạn có máy cài Android Studio hoặc dùng dịch vụ đóng gói miễn phí)
Dự án đã có sẵn tệp cấu hình [capacitor.config.json](../capacitor.config.json). Khi có môi trường có quyền cài Android Studio / JDK 17+:
```bash
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap add android
npx cap copy android
npx cap open android
```
Trong Android Studio chọn **Build → Build Bundle(s) / APK(s) → Build APK(s)** để xuất file `.apk`.
