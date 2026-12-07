# WebBoardgame by Zet 🎲

Nền tảng chơi Boardgame trực tuyến thời gian thực (Game mở đầu: **Catan 3–6 người** với luật kinh điển *Special Building Phase*).

## Cấu trúc Monorepo
- `packages/shared`: Kiểu dữ liệu TypeScript, hằng số tài nguyên và hệ tọa độ lục giác (`q, r`) dùng chung cho cả Client và Server.
- `packages/client`: Giao diện web React + Vite + Tailwind CSS + Bản đồ lục giác SVG tương tác.
- `packages/server`: Game Server Node.js + Socket.io + Kết nối Supabase (PostgreSQL & Auth).

## Chạy thử trên máy
```bash
npm install
npm run dev:client
```
