# SEAL9 · Bài giảng có giọng đọc

Trang web tĩnh (HTML, CSS, JavaScript thuần) với 3 nhóm khóa học: **Kiến trúc & Hệ thống**, **Nền tảng lập trình**, **Dữ liệu & Bảo mật** — 5 khóa, 44 module, 165 bài. Mỗi bài là một sơ đồ isometric chuyển động theo từng bước, có giọng đọc tiếng Việt và phụ đề.

## Mở trang

- Mở thẳng `index.html` trong trình duyệt, hoặc
- chạy một máy chủ tĩnh bất kỳ trong thư mục này, ví dụ `python3 -m http.server 8000`, rồi vào http://localhost:8000.

Có thể đưa nguyên thư mục lên GitHub Pages, Netlify hay Vercel (không cần bước build).

## Cấu trúc

- `index.html`: danh mục khóa học theo 3 nhóm
- `track/<khóa>.html`: trang từng khóa (module và bài)
- `learn/<bài>.html#<bước>`: trình phát bài học
- `data/`: nội dung bài học và danh mục (file `.js`, chạy được cả khi mở file trực tiếp)
- `audio/<bài>/<bước>.mp3`: giọng đọc
- `assets/`: CSS (`site.css` là stylesheet gốc, `seal9.css` là bảng màu SEAL9), JavaScript, font, GSAP

## Tạo lại

`tools/` chứa script sinh lại toàn bộ trang từ mã nguồn bài giảng gốc (cần Bun): `ATLAS_DIR=<thư mục nguồn> ATLAS_URL=<máy chủ nguồn đang chạy> bun tools/build.ts`.
