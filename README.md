# SimpleTPAHome — Legacy Fabric Server 1.6.4 & Better Than Wolves CE 3.x (Java 17)

Mod Minecraft Server nhẹ, ổn định và không chặn luồng chính (Server Main Thread) dành riêng cho **Minecraft 1.6.4 + Legacy Fabric Server + Better Than Wolves: Community Edition (CE 3.x) + Java 17**.

## 1. Môi trường mục tiêu (Cố định)
- **Minecraft:** 1.6.4
- **Mod Loader:** Legacy Fabric Loader >= 0.14.19 (Legacy Fabric Intermediary 1.6.4 + BTW Community Mappings `1.0.3`)
- **Tương thích:** Chạy chung hoàn hảo với **Better Than Wolves: Community Edition (BTW CE 3.0.x / 3.1.x)** và cả Legacy Fabric Server 1.6.4 thuần
- **Java Runtime:** Java 17
- **Nền tảng:** Dedicated Server (`"environment": "server"` — chỉ cài trên Server, Client không cần cài)
- **File phát hành:** `SimpleTPAHome-1.0.0.jar`

## 2. Tự động biên dịch file JAR trên GitHub (Không cần cài Java / Gradle trên máy)
Toàn bộ quá trình biên dịch diễn ra tự động trên **GitHub Actions** (`.github/workflows/build.yml`):
1. Đẩy mã nguồn dự án lên nhánh `main` trên GitHub.
2. GitHub Actions tự động kích hoạt, thiết lập **Java 17 + Gradle 8.8 (có Cache)**, biên dịch trên **Legacy Fabric 1.6.4 + BTW Mappings** và chạy 13 bài kiểm thử JUnit 5.
3. Trước khi xuất bản, workflow tự động kiểm tra 6 tiêu chí của `build/libs/SimpleTPAHome-1.0.0.jar`: tồn tại file, dung lượng hợp lệ, chứa `fabric.mod.json`, đúng metadata & phụ thuộc `minecraft: 1.6.4` / `java: >=17`, đủ class đã biên dịch và bytecode chuẩn Java 17.
4. Vào tab **Actions** → chọn lượt chạy màu xanh mới nhất → tải trực tiếp **SimpleTPAHome-1.0.0.jar** trong mục **Artifacts**.
5. Để phát hành chính thức: trên giao diện web GitHub tạo **Tag/Release** dạng `v1.0.0` — workflow sẽ tự động tạo **GitHub Release** và đính kèm sẵn `SimpleTPAHome-1.0.0.jar`.

## 3. Hướng dẫn cài đặt chung với Better Than Wolves CE 3.x trên Server 1.6.4 (Java 17)
1. **Cài Java 17:** Đảm bảo máy chủ đã cài **Java 17** (Eclipse Temurin / Adoptium JDK 17). Kiểm tra bằng lệnh `java -version`.
2. **Cài Legacy Fabric Server 1.6.4:**
   - Tải **Legacy Fabric Installer** tại `https://legacyfabric.net/`.
   - Chọn tab **Server**, Minecraft Version = **1.6.4**, Loader Version >= `0.14.19` (khuyến nghị bản mới nhất `0.16.x`).
   - Chọn thư mục máy chủ, bấm **Install** rồi bấm **Download Server Jar** (tạo ra `fabric-server-launch.jar` và `server.jar`).
3. **Cài Better Than Wolves CE 3.x + SimpleTPAHome vào thư mục `mods/`:**
   - Tải **Better Than Wolves: Community Edition** bản 1.6.4 Legacy Fabric (ví dụ `btwce-3.1.1.jar`) từ Modrinth (`https://modrinth.com/mod/btwce`).
   - Tải **`SimpleTPAHome-1.0.0.jar`** từ GitHub Actions Artifacts hoặc GitHub Releases.
   - Chép cả 2 file vào thư mục `mods/` của server:
     - `mods/btwce-3.1.1.jar`
     - `mods/SimpleTPAHome-1.0.0.jar`
   - *(Lưu ý: `SimpleTPAHome` là mod **Server-Only** — người chơi trên máy Client chỉ cần cài Better Than Wolves CE 3.x, KHÔNG cần cài thêm `SimpleTPAHome`).*
4. **Khởi động Server bằng Java 17:**
   - Windows (`start.bat`): `java -Xmx2G -jar fabric-server-launch.jar nogui`
   - Linux (`start.sh`): `java -Xmx2G -jar fabric-server-launch.jar nogui`
   - *(Nếu máy cài nhiều bản Java, trỏ đường dẫn đầy đủ tới `java.exe` của JDK 17).*
5. **Kiểm tra khởi chạy thành công:**
   - Trong console server sẽ hiển thị: `[SimpleTPAHome] Initialized v1.0.0 for Legacy Fabric Server 1.6.4 (Java 17, BetterThanWolves=true).`
   - Mod sẽ tự động tạo:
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
