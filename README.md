# SimpleTPAHome — Fabric Dedicated Server 1.6.4 (Java 17)

Mod Minecraft Server nhẹ, ổn định và không chặn luồng chính (Server Main Thread) dành riêng cho **Minecraft 1.6.4 + Fabric Server (Ornithe/Legacy Fabric) + Java 17**.

## 1. Môi trường mục tiêu (Cố định)
- **Minecraft:** 1.6.4
- **Mod Loader:** Fabric Loader >= 0.15.0 (Ornithe 1.6.4 / Ploceus + Feather mappings Gen 2)
- **Java Runtime:** Java 17
- **Nền tảng:** Dedicated Server (`"environment": "server"`)
- **File phát hành:** `SimpleTPAHome-1.0.0.jar`

## 2. Tự động biên dịch file JAR trên GitHub (Không cần cài Java / Gradle trên máy)
Toàn bộ quá trình biên dịch diễn ra tự động trên **GitHub Actions** (`.github/workflows/build.yml`):
1. Tạo repository mới trên GitHub và đẩy toàn bộ mã nguồn dự án lên nhánh `main`.
2. GitHub Actions tự động kích hoạt, thiết lập **Java 17 + Gradle (có Cache)**, biên dịch và chạy 13 bài kiểm thử JUnit 5.
3. Trước khi xuất bản, workflow tự động kiểm tra 6 tiêu chí của `build/libs/SimpleTPAHome-1.0.0.jar`: tồn tại file, dung lượng hợp lệ, chứa `fabric.mod.json`, đúng metadata & phụ thuộc `minecraft: 1.6.4` / `java: >=17`, đủ class đã biên dịch và bytecode chuẩn Java 17.
4. Vào tab **Actions** → chọn lượt chạy màu xanh mới nhất → tải trực tiếp **SimpleTPAHome-1.0.0.jar** trong mục **Artifacts**.
5. Để phát hành chính thức: trên giao diện web GitHub tạo **Tag/Release** dạng `v1.0.0` — workflow sẽ tự động tạo **GitHub Release** và đính kèm sẵn `SimpleTPAHome-1.0.0.jar`.

## 3. Hướng dẫn cài đặt vào Fabric Server 1.6.4
1. Đảm bảo máy chủ đang chạy **Fabric Server 1.6.4** trên **Java 17**.
2. Tải `SimpleTPAHome-1.0.0.jar` từ GitHub Actions Artifacts hoặc GitHub Releases.
3. Sao chép `SimpleTPAHome-1.0.0.jar` vào thư mục `mods/` của Fabric Server 1.6.4.
4. Khởi động máy chủ. Mod sẽ tự động tạo:
   - `config/simpletpahome.json` — File cấu hình chính
   - `config/simpletpahome/lang/vi_vn.json` — Ngôn ngữ Tiếng Việt
   - `config/simpletpahome/lang/en_us.json` — Ngôn ngữ Tiếng Anh
   - `config/simpletpahome/playerdata/<uuid>.json` — Dữ liệu Home & trạng thái người chơi theo UUID
   - `config/simpletpahome/backups/` — Bản sao lưu tự động

## 4. Hướng dẫn sử dụng lệnh

### Hệ thống Simple TPA
| Lệnh | Quyền | Chức năng |
| --- | --- | --- |
| `/tpa <player>` | `simpletpahome.tpa` | Gửi yêu cầu dịch chuyển đến người chơi |
| `/tpahere <player>` | `simpletpahome.tpahere` | Yêu cầu người chơi dịch chuyển đến bạn |
| `/tpaccept` | `simpletpahome.tpa` | Chấp nhận yêu cầu TPA đang chờ |
| `/tpdeny` | `simpletpahome.tpa` | Từ chối yêu cầu TPA đang chờ |
| `/tpcancel` | `simpletpahome.tpa` | Hủy yêu cầu TPA bạn đã gửi |
| `/tpatoggle` | `simpletpahome.tpa` | Bật/tắt nhận yêu cầu TPA |
| `/tpa` | `simpletpahome.tpa` | Hiển thị hướng dẫn các lệnh TPA |

### Hệ thống Home
| Lệnh | Quyền | Chức năng |
| --- | --- | --- |
| `/sethome` | `simpletpahome.sethome` | Tạo Home mặc định (`home`) |
| `/sethome <name>` | `simpletpahome.sethome` | Tạo Home theo tên |
| `/home` | `simpletpahome.home` | Dịch chuyển về Home mặc định |
| `/home <name>` | `simpletpahome.home` | Dịch chuyển đến Home theo tên |
| `/delhome <name>` | `simpletpahome.delhome` | Xóa Home theo tên |
| `/homes` | `simpletpahome.home` | Xem danh sách tất cả Home |
| `/renamehome <old> <new>` | `simpletpahome.sethome` | Đổi tên Home |

## 5. Chỉnh sửa cấu hình & Ngôn ngữ
Mở `config/simpletpahome.json`:
- `defaultHomeLimit`: Giới hạn Home mặc định (mặc định `3`).
- `tpaExpirationSeconds`: Thời gian hết hạn yêu cầu TPA (mặc định `60`).
- `teleportDelaySeconds`: Thời gian đếm ngược dịch chuyển (mặc định `3`).
- `tpaCooldownSeconds` / `homeCooldownSeconds`: Thời gian hồi lệnh (mặc định `30`).
- `cancelTeleportOnMove`: Hủy dịch chuyển nếu người chơi di chuyển trong khi đếm ngược (`true`).
- `safeLocationCheck`: Kiểm tra vị trí an toàn trước khi dịch chuyển (`true`).
- `commands`: Bật/tắt độc lập từng lệnh.
- `adminUuids`: Danh sách UUID quản trị viên bỏ qua giới hạn Home và Cooldown.
- `defaultLanguage`: Chọn `"vi_vn"` hoặc `"en_us"`. Có thể sửa trực tiếp các câu thông báo trong `config/simpletpahome/lang/` mà không cần biên dịch lại mod.
