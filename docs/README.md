# Thư mục tài liệu & mẫu dữ liệu (`docs/`)

> [!WARNING]
> **Lưu ý quan trọng:** Các tệp `balance.sample.json` và `situations.sample.json` trong thư mục này **chỉ là dữ liệu mẫu để đối chiếu cấu trúc**, **CHƯA phải dữ liệu chính thức** của game.
> Khi triển khai trong Unity, dữ liệu chính thức do bạn chốt sẽ được đặt tại `Assets/StreamingAssets/balance.json` và `Assets/StreamingAssets/situations.json`.

## Danh sách tệp
- `ke_hoach.md`: Kế hoạch kỹ thuật cho bản mẫu và lộ trình 8 mốc.
- `balance.sample.json`: Mẫu cấu trúc thông số thời gian, chỉ số (`no`, `tinh_tao`, `tien_bo`, `vui`, `gan_ket`, `niem_tin_me`, `kien_nhan`, `them_game`), quy tắc ngưỡng, tuần tra của `me`, và mini-game nấu mâm cơm (chọn nguyên liệu đủ nhóm chất).
- `situations.sample.json`: Mẫu cấu trúc tình huống, mã nhân vật (`ba`, `me`, `anh`, `ut`), mã phòng (`bep`, `phong_ngu`, `goc_hoc`, `san`), mã buổi (`sang`, `chieu`, `toi`, `dem`), và 7 mã cách xử lý (`ra_lenh`, `giai_thich`, `thoa_thuan`, `lam_cung`, `nhuong_bo`, `choi_len`, `xin_phep`).
