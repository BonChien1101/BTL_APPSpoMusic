# SpoMusic — Ứng dụng Nghe nhạc Trực tuyến & Ngoại tuyến Đa nền tảng

Bài tập lớn học phần **Phát triển ứng dụng cho các thiết bị di động** (`INT1449-20261-03`) — Học viện Công nghệ Bưu chính Viễn thông (PTIT).

- **Giảng viên hướng dẫn:** Bùi Khắc Ngọc, Trần Quang Đại
- **Mã nguồn GitHub:** [BonChien1101/BTL_APPSpoMusic](https://github.com/BonChien1101/BTL_APPSpoMusic)
- **Web PWA & API (Render):** [https://spomusic-api.onrender.com/app](https://spomusic-api.onrender.com/app)
- **Thiết kế UI/UX (Figma):** [SpoMusic — Thiết kế UI/UX](https://www.figma.com/design/75II8wu6u5rXyMUOfhrv0W/Untitled?node-id=0-1&t=n3PpMfqyYkzH1Aw6-1)


---

## Thành viên nhóm thực hiện

| STT | Họ và tên | Mã sinh viên | Vai trò | Phân hệ Di động phụ trách (`mobile-app`) | Router API phụ trợ (`server`) |
| :-: | :--- | :---: | :--- | :--- | :--- |
| 1 | **Trương Công Chiến** | `B24DCCC040` | Nhóm trưởng | Khung điều hướng `App.js`, cấu hình (`app.config.js`, `babel.config.js`, `plugins/*`, `scripts/*`), `src/config/*`, Module Khám phá & Tìm kiếm (`src/modules/discovery/*`) | `main.py`, `utils.py`, `routers/discovery.py` |
| 2 | **Nguyễn Văn Hưng** | `B24DCCC141` | Thành viên | Module Trình phát nhạc, Hàng đợi & Lời bài hát Karaoke (`src/modules/player/*`) | `routers/player.py` |
| 3 | **Phạm Thế Vinh** | `B24DCCC291` | Thành viên | Module Tài khoản, Thư viện cá nhân & Tải nhạc Offline (`src/modules/library/*`) | `routers/library.py` |

---

## Tính năng chính

- **Khám phá & Tìm kiếm (`discovery`):** Trang chủ gợi ý, lưới Nghe nhanh, Vừa nghe gần đây (tối đa 20 bài), bảng Thịnh hành, lọc 8 chủ đề Moods có bộ nhớ đệm; tìm kiếm Debounce `300ms` (trả `0ms` khi hit cache), lưu tối đa 10 từ khóa gần đây.
- **Trình phát nhạc & Karaoke (`player`):** Phát nền và điều khiển ngoài màn hình khóa (`AudioPlaylist` 3 ngăn trên Android/iOS, `MediaSession` trên Web); đĩa than xoay, vuốt ngang chuyển bài, thanh tua chống giật, tốc độ phát `0.75x – 1.5x`; hàng đợi ưu tiên (`Phát kế`), Radio vô tận, trộn/lặp bài, hẹn giờ tắt; lời Karaoke `.LRC` (YouTube Music → Zing MP3 → LRCLIB) kèm dịch song ngữ sang tiếng Việt.
- **Tài khoản, Thư viện & Offline (`library`):** Đăng ký/đăng nhập (băm mật khẩu `PBKDF2-HMAC-SHA256` 100.000 vòng + session token `HMAC-SHA256`), chế độ dùng nhanh tài khoản `Demo`; quản lý Yêu thích, Playlist, Đã tải Offline, sắp xếp A–Z tiếng Việt, đồng bộ gộp hai chiều gom thay đổi `600ms`; tải nhạc `.m4a/.mp3` kèm ảnh bìa để nghe khi tắt mạng và tùy chỉnh Server API/OTA trong `SettingsModal`.
- **Cập nhật từ xa (OTA):** Kiểm tra bản vá JS/asset nền bằng `expo-updates` (giãn cách `120s`, không ngắt ngang khi đang phát nhạc).

---

## Kiến trúc hệ thống (Lai)

Do IP trung tâm dữ liệu đám mây (Render) thường bị YouTube trả lỗi `LOGIN_REQUIRED` ở endpoint `youtubei/v1/player`, hệ thống tách luồng dữ liệu theo nền tảng:
- **Android / iOS Native:** Gọi trực tiếp YouTube Music InnerTube qua `src/config/ytmusic.js` (bằng IP mạng thiết bị), dự phòng sang FastAPI khi lỗi.
- **Web PWA (`/app`):** Gọi danh mục, lời bài hát và dịch qua FastAPI trên Render; phát âm thanh qua cầu nối YouTube IFrame API (`window.YT.Player`).
- **Dịch vụ FastAPI (`server/`):** Phụ trách xác thực tài khoản, đồng bộ dữ liệu JSON hai chiều (`textdb.dev`), proxy tải âm thanh hỗ trợ HTTP `206 Partial Content` và cung cấp tệp tĩnh Web PWA.

---

## Công nghệ sử dụng

- **Ứng dụng Di động:** React Native `0.88.1`, React `19.3.0`, Expo SDK `~58.0.0`, `react-native-web` `~0.21.4`, React Navigation v7, `expo-audio`, `expo-file-system`, `expo-updates`, `@react-native-async-storage/async-storage`, `@expo/vector-icons`.
- **Giao diện chủ đạo:** Dark Mode — Dark Charcoal (`#161114`) kết hợp màu nhấn Peach Fuzz (`#FFBE98`), thiết kế tối ưu thao tác một tay.
- **Dịch vụ API phụ trợ:** Python `3.12.6`, FastAPI, Uvicorn, Requests.
- **CI/CD & Triển khai:** GitHub Actions (build song song Android APK & iOS unsigned IPA), Docker, Render (Singapore).

---

## Cấu trúc thư mục

```text
BTL_APPSpoMusic/
├── .github/workflows/build-ios-ipa.yml   # CI build Android APK & iOS unsigned IPA
├── .gitignore                            # Có ngoại lệ giữ font icon Web (!server/web/assets/node_modules/)
├── render.yaml                           # Cấu hình triển khai Web Service trên Render
├── mobile-app/
│   ├── App.js, app.config.js, app.json, babel.config.js, eas.json, package.json
│   ├── plugins/withCleartextTraffic.js   # Cho phép gọi HTTP local trên Android khi dev/test
│   ├── scripts/enhance-web-pwa.mjs       # Sinh manifest.json và meta iOS PWA
│   └── src/
│       ├── config/   (api.js, theme.js, ytmusic.js)
│       └── modules/
│           ├── discovery/ (HomeScreen.js, SearchScreen.js)
│           ├── player/    (PlayerContext.js, MiniPlayer.js, PlayerScreen.js, LyricsView.js)
│           └── library/   (AuthScreen.js, LibraryContext.js, LibraryScreen.js, OfflineManager.js, SettingsModal.js)
└── server/
    ├── Dockerfile, main.py, requirements.txt, utils.py
    ├── routers/ (discovery.py, player.py, library.py)
    └── web/                              # Tệp tĩnh Web PWA (sinh ra sau lệnh npm run build:web)
```

---

## Yêu cầu môi trường

- **Node.js:** `22 LTS` (kèm `npm`)
- **Python:** `3.12`
- **Thiết bị thử nghiệm:** Ứng dụng **Expo Go** trên điện thoại Android/iOS (hoặc máy ảo), trình duyệt Web bất kỳ
- **Tùy chọn:** **Docker** nếu muốn chạy Backend bằng container

---

## Hướng dẫn chạy dự án khi phát triển

### 1. Khởi chạy Backend API (`server/`)

**Windows (PowerShell / CMD):**
```bash
cd server
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
python main.py
```

**macOS / Linux:**
```bash
cd server
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
python main.py
```

Server mặc định chạy tại `http://localhost:8000` (tài liệu Swagger UI ở `/docs`, Web PWA ở `/app` sau khi đã build).

**Hoặc chạy Backend bằng Docker (cổng `7860`):**
```bash
cd server
docker build -t spomusic-api .
docker run -p 7860:7860 spomusic-api
```

### 2. Khởi chạy Ứng dụng Di động (`mobile-app/`)

```bash
cd mobile-app
npm install
npx expo start
```

Quét mã QR bằng **Expo Go** trên điện thoại, hoặc nhấn `a` (Android Emulator) / `i` (iOS Simulator) / `w` (trình duyệt Web).

### 3. Kết nối điện thoại thật với Backend local

1. Đảm bảo điện thoại và máy tính chạy server dùng chung mạng Wi-Fi (hoặc Tailscale/LAN).
2. Lấy IP LAN của máy tính (ví dụ `192.168.1.x`).
3. Mở **Cài đặt (`SettingsModal`)** trong app → mục **Địa chỉ Server API** → nhập `http://192.168.1.x:8000` → bấm **Lưu & Test**. *(Plugin `withCleartextTraffic.js` đã bật `usesCleartextTraffic` để Android cho phép kết nối HTTP nội bộ khi test.)*

> Khi sử dụng bản deploy sẵn trên Render (`https://spomusic-api.onrender.com`), bạn không cần chạy Backend ở máy cá nhân.

---

## Các lệnh Build, Cập nhật & Triển khai

### 1. Build bản Web PWA (xuất vào `server/web/`)

Chạy lệnh này trước khi commit hoặc deploy để Backend phục vụ đúng giao diện Web tại `/app` (bao gồm `manifest.json`, `icon.png` và font icon `Ionicons`):

```bash
cd mobile-app
npm run build:web
```

Sau khi build xong, chạy `python main.py` trong `server/` rồi mở `http://localhost:8000/app` để kiểm tra.

### 2. Đẩy bản cập nhật OTA (Over-The-Air)

Dùng khi chỉ sửa code JavaScript / giao diện / asset (không thêm thư viện native mới):

```bash
cd mobile-app

# Cập nhật cho bản app đã đóng gói (.apk / .ipa) — bắt buộc truyền message
npm run ota -- "Sua loi giao dien"

# Cập nhật cho bản chạy qua Expo Go (có thể bỏ trống message để dùng mặc định)
npm run ota:expogo
npm run ota:expogo -- "Cap nhat SpoMusic Expo Go"
```


### 3. Build file cài đặt Android (`.apk`) và iOS (`.ipa` không ký)

Dự án cấu hình đóng gói tự động bằng GitHub Actions trong `.github/workflows/build-ios-ipa.yml` (chạy song song 2 job):

- **`build-android-apk`** (`ubuntu-latest`, Node 22, Java 21, Gradle `assembleRelease`): tạo APK cho kiến trúc `arm64-v8a` và `armeabi-v7a`.
- **`build-ios-ipa`** (`macos-latest`, `pod install`, `xcodebuild`): tạo gói `.ipa` không ký (unsigned) phục vụ cài đặt thử nghiệm qua công cụ sideload.

**Cách kích hoạt:**
1. Push mã nguồn mới nhất lên GitHub.
2. Mở tab **Actions** trên repository → chọn workflow **Build SpoMusic APK & IPA**.
3. Bấm **Run workflow** (nhánh `main`) → chờ hoàn tất → tải 2 tệp trong mục **Artifacts**.

### 4. Triển khai Backend lên Render

Kết nối repository GitHub với **Render** bằng tệp `render.yaml` ở thư mục gốc (Python `3.12.6`, vùng Singapore). Lưu ý chạy `npm run build:web` và commit thư mục `server/web/` trước khi deploy để đường dẫn `/app` hoạt động đầy đủ.

---

## Tổng quan API phụ trợ (`server/`)

| Phương thức | Đường dẫn | Router | Mô tả |
| :---: | :--- | :--- | :--- |
| `GET` | `/` | `main.py` | Trạng thái dịch vụ, phiên bản và đường dẫn Web PWA |
| `GET` | `/app`, `/manifest.json`, `/icon.png` | `main.py` | Tệp tĩnh bản Web PWA từ `server/web/` |
| `GET` | `/home` | `discovery.py` | Danh sách bài hát Trang chủ (có `FALLBACK_SONGS`) |
| `GET` | `/moods?genre=...` | `discovery.py` | Lọc danh sách theo chủ đề Mood |
| `GET` | `/search?q=...` | `discovery.py` | Tìm kiếm gộp YouTube Music & Zing MP3 (đã khử trùng) |
| `GET` | `/related/{video_id}` | `discovery.py` | Danh sách bài gợi ý Radio vô tận |
| `GET` | `/stream/{video_id}` | `player.py` | Trích xuất `streamUrl`, `hlsUrl`, `downloadUrl`, `ext` |
| `GET` | `/resolve-yt?q=...&exclude=...` | `player.py` | Tìm video thay thế khi Web player bị lỗi nhúng `101`/`150` |
| `GET` | `/audio/{video_id}` | `player.py` | Proxy luồng âm thanh hỗ trợ HTTP `206` Range / tải xuống |
| `GET` | `/lyrics` | `player.py` | Lấy lời đồng bộ `.LRC` hoặc lời thường |
| `GET` | `/translate?text=...` | `player.py` | Dịch lời bài hát sang tiếng Việt |
| `POST` | `/auth/register`, `/auth/login` | `library.py` | Đăng ký / đăng nhập, cấp HMAC session token |
| `GET` / `PUT` | `/user/sync` | `library.py` | Đọc / đồng bộ Favorites và Playlists |

---

## Kiểm tra nhanh khi gặp lỗi

- **Mở `/app` bị `404` hoặc mất icon trên Web:** Chạy lại `cd mobile-app && npm run build:web` và kiểm tra quy tắc `!server/web/assets/node_modules/` trong `.gitignore`.
- **Android báo lỗi mạng khi gọi server local:** Đảm bảo URL dùng đúng `http://<IP-LAN>:8000` (không dùng `localhost` trên điện thoại thật) và kiểm tra tường lửa máy tính.
- **Một số gói thư viện chưa khai báo tường minh:** Nếu máy mới báo thiếu `expo-constants`, chạy `cd mobile-app && npx expo install expo-constants`.
- **Kiểm tra cú pháp Python nhanh:** `python -m py_compile server/utils.py server/main.py`
