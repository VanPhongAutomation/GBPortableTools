# GBCalculator Portable (Cross-Platform)

Phiên bản **Portable & Offline-first** đa nền tảng xây dựng từ mã nguồn [VanPhongAutomation/GBCalculator](https://github.com/VanPhongAutomation/GBCalculator), hỗ trợ 2 hình thức phân phối siêu gọn nhẹ từ chung 1 mã nguồn:

1. **Phương án 1 — Tauri v2 Desktop Portable (`~3.6 MB`)**:
   - Windows: 1 file duy nhất `release/GBCalculator-Portable-win-x64.exe` (không cần cài đặt, chạy thẳng từ USB).
   - macOS: `.app` / `.dmg` (Apple Silicon & Intel).
   - Linux: `.AppImage` portable.
   - Tích hợp sẵn nút **Ghim cửa sổ nổi (Always on Top)**, **hộp thoại lưu file gốc (Native Save Dialog)** khi xuất QR PNG/SVG, và tự động lưu toàn bộ cài đặt + lịch sử Calculator + thống kê Soroban + tỉ giá cache ra file `gbcalculator-data.json` nằm ngay cạnh file chạy.

2. **Phương án 2 — Single-File HTML Portable (`~1.06 MB`)**:
   - 1 file duy nhất `release/GBCalculator-Portable.html` (đã gộp trọn JS, CSS, SVG icon và font `Be Vietnam Pro` + `JetBrains Mono` cục bộ).
   - Chạy hoàn toàn offline trên **mọi hệ điều hành** (Windows, macOS, Linux, Android, iOS) chỉ bằng trình duyệt có sẵn.

---

## Các tính năng chính

1. **Bàn tính Soroban 23 cột** — 4 theme gỗ/màu, vật lý gạt hạt liên hoàn, âm thanh Web Audio API tổng hợp offline, chọn cột đơn vị, Undo (`Ctrl+Z`), chế độ Toàn màn hình.
2. **Luyện tập & Hướng dẫn Soroban** — 4 phép tính (`+ − × ÷`), 6 cấp độ, giải thích từng bước kèm bàn tính tương tác và thống kê streak (có lưu tiến độ).
3. **Win11 Calculator** — chế độ Standard & Scientific, thanh nhập biểu thức nhanh, Lịch sử & Bộ nhớ (có lưu bền vững).
4. **Bit Inspector (8 / 16 / 32 / 64-bit)** — lưới bit tương tác, đồng bộ HEX/DEC/BCD/OCT/BIN/IEEE-754 Float/ASCII, Swap Byte/Word/DWord & sơ đồ Endian.
5. **Converter, Dewpoint & Scale (Raw ⇄ Real)** — đo lường tĩnh/động, chuyển đổi 16 tiền tệ (offline + cập nhật tỉ giá Internet tùy chọn), tính điểm sương Magnus-Tetens, và **Scale tuyến tính Analog/PLC** (`Min/Max Raw` ⇄ `Min/Max Real` Engineering Unit, preset 0–27648 / 4–20 mA / 0–10 V, Clamp, công thức ST và bảng kiểm chuẩn).
6. **QR Code Generator (100% cục bộ)** — 8 loại nội dung, tùy chỉnh ECC/màu sắc/bo chấm/tiêu đề, xuất SVG/PNG/Copy.

---

## Lệnh phát triển & Build

```bash
# Cài đặt dependencies
npm install

# Chạy bản Web dev
npm run dev

# Chạy bản Desktop Tauri dev
npm run tauri:dev

# Build Phương án 2: Single-File HTML -> release/GBCalculator-Portable.html
npm run build:html

# Build Phương án 1: Tauri Desktop Portable -> release/GBCalculator-Portable-win-x64.exe
npm run build:tauri

# Build cả 2 phương án
npm run build:all
```

> **Build đa nền tảng tự động (Windows / macOS / Linux / HTML):** Đã cấu hình sẵn trong `.github/workflows/build-portable.yml` (chạy thủ công qua *Actions → Run workflow* hoặc tự động khi push tag `v*`).
