# Bảng cân bằng chi tiết & Mô phỏng kiểm chứng (`balance.json` v2)

Tài liệu này ghi lại toàn bộ thông số chính thức trong `Assets/StreamingAssets/balance.json` và kết quả mô phỏng toán học cho 1 ngày chơi giỏi, 1 ngày chơi dở và kịch bản lạm dụng một cách xử lý duy nhất.

---

## 1. Quỹ thời gian trong ngày (`timeSettings`)
- **1 ngày chơi** = `10` phút thật = `4` buổi = `12` giờ hoạt động (`720` phút game):
  - `sang`: tỷ lệ `0.25` (2.5 phút thật) — `3` giờ game (`180` phút ngân sách).
  - `chieu`: tỷ lệ `0.25` (2.5 phút thật) — `4` giờ game (`240` phút ngân sách).
  - `toi`: tỷ lệ `0.30` (3.0 phút thật) — `3` giờ game (`180` phút ngân sách).
  - `dem`: tỷ lệ `0.20` (2.0 phút thật) — `2` giờ game (`120` phút ngân sách).

---

## 2. Giá trị đầu ngày (`initialStats`, thang 0–100)

| Nhóm / Nhân vật | `no` | `tinh_tao` | `tien_bo` | `vui` | `gan_ket` | `niem_tin_me` | `kien_nhan` | `them_game` |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `anh` (14 tuổi) | 65 | 75 | 45 | 55 | — | — | — | — |
| `ut` (6 tuổi) | 60 | 80 | 45 | 70 | — | — | — | — |
| Chung (`shared`) | — | — | — | — | 55 | 65 | — | — |
| `ba` | — | — | — | — | — | — | 70 | 45 |

---

## 3. Tốc độ thay đổi tự nhiên mỗi giờ game (`hourlyDrift`)

| Buổi (Số giờ) | `anh.no` | `anh.tinh_tao` | `anh.vui` | `ut.no` | `ut.tinh_tao` | `ut.vui` | `ba.kien_nhan` | `ba.them_game` |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `sang` (3h) | -6/h (-18) | -3/h (-9) | -2/h (-6) | -7/h (-21) | -3/h (-9) | -2/h (-6) | -1/h (-3) | +4/h (+12) |
| `chieu` (4h) | -6/h (-24) | -5/h (-20) | -3/h (-12) | -7/h (-28) | -5/h (-20) | -2/h (-8) | -1/h (-4) | +5/h (+20) |
| `toi` (3h) | -5/h (-15) | -5/h (-15) | -2/h (-6) | -6/h (-18) | -6/h (-18) | -2/h (-6) | -2/h (-6) | +5/h (+15) |
| `dem` (2h) | -3/h (-6) | -6/h (-12) | -2/h (-4) | -3/h (-6) | -7/h (-14) | -2/h (-4) | -1/h (-2) | +4/h (+8) |
| **Tổng cả ngày (12h)** | **-63** | **-56** | **-28** | **-73** | **-61** | **-24** | **-15** | **+55** |

- **Hồi phục qua đêm (`overnightRecovery`)**:
  - Ngủ đúng giờ: hai con `tinh_tao +45`, `no -10`; `ba.kien_nhan +35`, `ba.them_game -5`.
  - Thức khuya: hai con `tinh_tao +25`, `no -10`; `ba.kien_nhan +20`.

---

## 4. Các ngưỡng & Quy tắc liên kết (`statRules`)

| Điều kiện | Hiệu ứng hệ thống |
|---|---|
| `tinh_tao < 30` | Học còn một nửa hiệu quả (`x0.5` lên mức tăng `tien_bo`). |
| `vui < 30` | Con trì hoãn, phản ứng: tốn thêm `+20` phút và `+6` hao `kien_nhan` mỗi lần nhắc; cuối buổi vẫn `< 30` thì `gan_ket -4`. |
| `no < 30` | Đói dễ cáu: tiêu hao `kien_nhan` của `ba` nhân `x1.5`, con bị trừ thêm `vui -5` khi bị nhắc; cuối buổi vẫn `< 30` thì `gan_ket -4`. |
| `kien_nhan == 0` | Khóa mọi lựa chọn mềm mỏng, chỉ còn duy nhất `ra_lenh` (quát). |
| `them_game >= 70` | `ba` mất tập trung: hiệu quả tăng `tien_bo` / `gan_ket` chỉ còn `x0.7` và mỗi việc tốn thêm `+15` phút loay hoay. |
| `gan_ket >= 75` | Con tự giác: giảm `3` điểm hao `kien_nhan` khi dùng `giai_thich` / `thoa_thuan`, cuối ngày mỗi con tự cộng `tien_bo +4`. |
| Thất hứa cuối ngày | Không hoàn thành lời hứa tạo bởi `thoa_thuan`: `niem_tin_me -20`, `gan_ket -10`, `vui` của con bị hứa `-10`. |

---

## 5. Bảng tác động của từng hoạt động (`activities`) & 7 cách xử lý (`handlingMethods`)

### 5.1. Hoạt động nền
| Mã hoạt động | Phòng | Buổi cho phép | Chi phí | Tác động chính |
|---|---|---|---:|---|
| `bua_nhanh` | `bep` | `sang`, `chieu` | 40 phút | `anh.no +22`, `ut.no +22`, `ba.kien_nhan -2` |
| `nau_mam_com` (Mini-game) | `bep` | `sang`, `toi` | 75 phút | Đủ 4 nhóm chất: `anh.no +35`, `ut.no +35`, `anh.vui +5`, `ut.vui +5`, `gan_ket +3`, `niem_tin_me +5`, `ba.kien_nhan -4` (Thiếu chất: chỉ `+17 no`) |
| `kem_anh_hoc` | `goc_hoc` | `chieu`, `toi` | 60 phút | `anh.tien_bo +12`, `anh.tinh_tao -5`, `anh.vui -4`, `ba.kien_nhan -6` |
| `cung_ut_kham_pha` | `goc_hoc` | `sang`, `chieu`, `toi` | 50 phút | `ut.tien_bo +10`, `ut.vui +8`, `ut.tinh_tao -4`, `gan_ket +3`, `ba.kien_nhan -5` |
| `choi_chung_ngoai_san` | `san` | `sang`, `chieu`, `toi` | 50 phút | `anh.vui +14`, `ut.vui +14`, `anh.no -4`, `ut.no -4`, `gan_ket +4`, `ba.kien_nhan +6`, `ba.them_game -8` (Trả lời hứa `choi_cung_con`) |
| `do_con_ngu` | `phong_ngu` | `chieu`, `dem` | 45 phút | `anh.tinh_tao +12`, `ut.tinh_tao +16`, `niem_tin_me +2`, `ba.kien_nhan -3` |
| `phu_viec_nha` | `bep` | `sang`, `chieu`, `toi` | 45 phút | `niem_tin_me +6`, `ba.kien_nhan -4` |

### 5.2. 7 cách xử lý
| Mã xử lý | Chi phí phút | Hao `kien_nhan` | Mở khi `kien_nhan=0` | Hệ số mục tiêu & Đặc tính |
|---|---:|---:|:---:|---|
| `ra_lenh` | 20 | 6 | Có | Hệ số `0.85`; nhanh nhất nhưng `vui -12`, `gan_ket -6`. |
| `giai_thich` | 40 | 8 | Không | Hệ số `1.0`; cân bằng, `vui +2`, `gan_ket +3`. |
| `thoa_thuan` | 35 | 6 | Không | Hệ số `1.1`; `vui +6`, `gan_ket +3`, **tạo lời hứa** phải trả trong ngày. |
| `lam_cung` | 60 | 12 | Không | Hệ số `1.25`; tốt nhất (`vui +10`, `gan_ket +5`) nhưng ngốn thời gian & `kien_nhan` gấp đôi. |
| `nhuong_bo` | 20 | 2 | Không | Hệ số `0.2`; con vui ngay (`vui +8`) nhưng `tien_bo -5`, `niem_tin_me -8`. |
| `choi_len` | 45 | -3 (hồi 3) | Không | Rủi ro bị bắt `45%` (`65%` khi Mẹ gần). Trót lọt: `them_game -22`, `niem_tin_me -5`, `anh.tien_bo -4`. Bị bắt: `them_game -5`, `kien_nhan -14`, `niem_tin_me -18`, `gan_ket -8`. |
| `xin_phep` | 45 | -12 (hồi 12) | Không | Yêu cầu `niem_tin_me >= 60`. Chắc chắn: `them_game -30`, `niem_tin_me +3`, `gan_ket +2`. |

---

## 6. Mô phỏng kiểm chứng

### 6.1. Mô phỏng 1 Ngày chơi giỏi (Phân bổ thời gian, xin phép đàng hoàng, giữ lời hứa)
- **Sáng (145/180 phút)**: `bua_nhanh` (40p) + xử lý Út kén ăn bằng `lam_cung` (60p) + `phu_viec_nha` (45p).
  - *Kết thúc Sáng*: `anh(no=69, tt=66, tb=45, vui=49)` | `ut(no=79, tt=71, tb=45, vui=74)` | `gan_ket=60, niem_tin_me=71` | `ba(kien_nhan=49, them_game=57)`.
- **Chiều (185/240 phút)**: Đủ `niem_tin_me >= 60` nên `xin_phep` giải trí (45p) + `thoa_thuan` với `anh` hứa tối ra sân (35p) + `kem_anh_hoc` khi tỉnh táo (60p) + `do_con_ngu` nghỉ ngắn (45p).
  - *Kết thúc Chiều*: `anh(no=45, tt=53, tb=65, vui=39)` | `ut(no=51, tt=67, tb=45, vui=66)` | `gan_ket=65, niem_tin_me=76` | `ba(kien_nhan=42, them_game=47)`.
- **Tối (175/180 phút)**: Mini-game `nau_mam_com` đủ 4 nhóm chất (75p) + giữ lời hứa `choi_chung_ngoai_san` (50p) + `cung_ut_kham_pha` (50p).
  - *Kết thúc Tối*: `anh(no=61, tt=38, tb=65, vui=52)` | `ut(no=64, tt=45, tb=55, vui=87)` | `gan_ket=75` *(chạm ngưỡng tự giác!)*, `niem_tin_me=81` | `ba(kien_nhan=33, them_game=54)`.
- **Đêm (85/120 phút)**: Giải thích cho Út đi ngủ bằng `giai_thich` (40p, nhờ `gan_ket >= 75` chỉ tốn `5 kien_nhan`) + `do_con_ngu` (45p) + thưởng tự giác cuối ngày (`tien_bo +4` cho cả hai con).
  - **Kết quả cuối Đêm**: `anh(no=55, tt=38, tb=69, vui=48)` | `ut(no=58, tt=55, tb=59, vui=85)` | `gan_ket=78, niem_tin_me=83` | `ba(kien_nhan=23, them_game=62)`.

### 6.2. Mô phỏng 1 Ngày chơi dở (Chơi lén, bị bắt, nấu qua loa, thất hứa)
- **Sáng**: Bỏ bữa sáng để `choi_len` lần 1 (trót lọt nhưng `niem_tin_me -5`, `anh.tien_bo -4`), sau đó `ra_lenh` ép Út ăn.
  - *Kết thúc Sáng*: `anh(no=47, tt=66, tb=41, vui=49)` | `ut(no=51, tt=71, tb=45, vui=52)` | `gan_ket=49, niem_tin_me=60` | `ba(kien_nhan=64, them_game=35)`.
- **Chiều**: `thoa_thuan` hứa tối cho `anh` ra sân, rồi lại `choi_len` lần 2 và **bị Mẹ bắt** (`niem_tin_me -18`, `kien_nhan -14`, `them_game` chỉ giảm `-5`), `nhuong_bo` cho Út ăn vặt. `anh.no` tụt xuống `23 < 30` kéo `gan_ket -4`.
  - *Kết thúc Chiều*: `anh(no=23, tt=46, tb=49, vui=43)` | `ut(no=31, tt=51, tb=40, vui=52)` | `gan_ket=40, niem_tin_me=34` *(mất quyền `xin_phep`!)* | `ba(kien_nhan=38, them_game=50)`.
- **Tối**: Chọn thiếu nhóm chất trong `nau_mam_com` (`+17 no`, `anh.no` vẫn `25 < 30`), ép `anh` học lúc đang đói nên hao `kien_nhan` nhân `1.5` và cãi nhau vì Ba cũng chơi lén.
  - *Kết thúc Tối*: `anh(no=25, tt=26, tb=57, vui=20)` | `ut(no=30, tt=33, tb=40, vui=46)` | `gan_ket=30, niem_tin_me=34` | `ba(kien_nhan=7, them_game=65)`.
- **Đêm**: Con đói + Ba cạn sức khiến `kien_nhan` rơi thẳng về **`0`** (chỉ còn nút quát), cộng thêm quên trả lời hứa với `anh` bị phạt thất hứa (`niem_tin_me -20`, `gan_ket -10`, `anh.vui -10`).
  - **Kết quả cuối Đêm**: `anh(no=19, tt=14, tb=57, vui=6)` | `ut(no=24, tt=25, tb=40, vui=25)` | `gan_ket=14, niem_tin_me=14` | `ba(kien_nhan=0, them_game=73)`.

### 6.3. Chứng minh 2 nguyên tắc thiết kế cốt lõi
1. **Không có cách nào luôn thắng**:
   - Nếu người chơi chỉ bấm mãi lựa chọn tích cực nhất là `lam_cung` (`60` phút, `-12 kien_nhan`/lần): ngay buổi Sáng chỉ làm được 3 việc là hết sạch `180` phút (không kịp nấu ăn); sang buổi Chiều hai con rơi vào `no < 30` (`23` và `11`) làm mức hao `kien_nhan` tăng lên `18`/lần → ngay cuối buổi Chiều `ba.kien_nhan` tụt về **`0`** và `ba.them_game` vọt lên **`77`** (`>= 70`), buộc Ba rơi vào trạng thái quát tháo ở buổi Tối.
   - Tương tự: chuyên `ra_lenh` làm `vui < 30` gây trì hoãn; chuyên `nhuong_bo` làm sụp `tien_bo` và `niem_tin_me`; chuyên `thoa_thuan` mà không bố trí `50` phút trả lời hứa sẽ hứng phạt `-20 niem_tin_me`.
2. **Chơi lén (`choi_len`) không bao giờ lợi hơn xin phép (`xin_phep`)**:
   - Với xác suất bị phát hiện cơ sở `45%` (hoặc `65%` khi Mẹ tuần tra gần), kỳ vọng trung bình của 1 lần `choi_len` (cùng tốn `45` phút) chỉ giảm `~14` điểm `them_game`, làm mất trung bình `-11` đến `-13.5` điểm `niem_tin_me`, giảm `-4` điểm `kien_nhan` và kéo tụt `anh.tien_bo`.
   - Trong khi đó, `xin_phep` (cùng tốn `45` phút, mở khi Ba giữ `niem_tin_me >= 60`) giảm chắc chắn `-30` điểm `them_game`, hồi `+12` điểm `kien_nhan`, cộng `+3 niem_tin_me` và `+2 gan_ket`.
