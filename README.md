# SpoMusic — Ứng dụng Nghe nhạc Trực tuyến & Ngoại tuyến Đa nền tảng

Bài tập lớn học phần **Thiết kế & Lập trình Thiết bị Di động**.

## Thành viên nhóm thực hiện

| STT | Họ và tên | Mã sinh viên | Vai trò | Phân hệ Di động phụ trách (`mobile-app`) | Router API phụ trợ (`server`) |
| :-: | :--- | :---: | :--- | :--- | :--- |
| 1 | **Trương Công Chiến** | `B24DCCC040` | Nhóm trưởng | Khung điều hướng `App.js`, `src/config/*`, Module Khám phá & Tìm kiếm (`src/modules/discovery/*`) | `server/main.py`, `server/utils.py`, `routers/discovery.py` |
| 2 | **Nguyễn Văn Hưng** | `B24DCCC141` | Thành viên | Module Trình phát nhạc, Hàng đợi & Lời bài hát Karaoke (`src/modules/player/*`) | `routers/player.py` |
| 3 | **Phạm Thế Vinh** | `B24DCCC291` | Thành viên | Module Tài khoản, Thư viện cá nhân & Tải nhạc Offline (`src/modules/library/*`) | `routers/library.py` |

## Tài liệu Thiết kế Giao diện (UI/UX Design System)
- **Figma UI/UX Design:** [SpoMusic — Thiết kế UI/UX (Figma)](https://www.figma.com/design/soCMavNHI2z4L46VMy3o5t/SpoMusic?node-id=0-1&t=VSWOnZkbfrXaiVmv-1)

## Công nghệ sử dụng
- **Ứng dụng Di động:** React Native (Expo SDK 58), React Navigation, Expo Audio, Expo FileSystem, AsyncStorage.
- **Giao diện chủ đạo:** Dark Mode (`#161114`) kết hợp tông màu Peach Fuzz (`#FFBE98`), màu của năm 2024 hay sao ấy, đẹp lắm heheheehe.
- **Dịch vụ API phụ trợ:** Python 3.12, FastAPI, Uvicorn.

## Hướng dẫn chạy dự án khi phát triển

### 1. Khởi chạy Backend API (`server/`)
```bash
cd server
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
python main.py
```

### 2. Khởi chạy Ứng dụng Di động (`mobile-app/`)
```bash
cd mobile-app
npm install
npx expo start
```

