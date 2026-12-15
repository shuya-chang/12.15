# Neon Snake｜霓虹貪食蛇

現代深色科技風的 HTML5 貪食蛇網頁遊戲。純 HTML / CSS / JavaScript 打造，**零執行期依賴、可離線遊玩**，同時支援桌機鍵盤與手機觸控。

<p align="center">
  <img src="preview.png" alt="Neon Snake 桌機版預覽" width="100%">
</p>

<p align="center">
  <img src="preview-mobile.png" alt="Neon Snake 手機版預覽" width="300">
</p>

## 遊戲簡介

操控一條霓虹蛇，在 24 × 24 的深色網格中吞噬粉色能量核心。每吃一顆，分數 +10、蛇身 +1 格，移動速度也會逐步提升；撞到牆壁或自己的身體即遊戲結束。搭配合成音效、粒子特效、螢幕震動與最高分紀錄，帶來街機般的即時回饋。

## 功能特色

- **完整遊戲流程**：開始、暫停 / 繼續、重新開始、Game Over 結算、再玩一次。
- **分數與最高紀錄**：即時顯示目前分數、最高分與遊戲狀態；最高分透過 `localStorage` 保存在瀏覽器端。
- **自動加速**：每吃 3 顆能量核心提升 1 級速度（最高 LV.8），右側面板即時顯示速度等級與每格間隔。
- **防止反向自殺**：不可直接反向移動；快速連按兩次轉向會自動排入佇列，操作更順手。
- **桌機 + 手機操作**：方向鍵 / WASD、畫面上的方向按鈕、在遊戲區滑動（Swipe）皆可控制。
- **智慧暫停**：切換分頁或視窗失焦時自動暫停，不怕回來時已經撞牆。
- **霓虹視覺**：Canvas 2D 繪製漸層蛇身、發光能量核心、粒子爆發、擴散光環、+10 浮動文字與畫面震動。
- **合成音效**：以 Web Audio API 即時合成開始、進食、升級、暫停、結束與破紀錄音效，可一鍵開關並記住偏好。
- **響應式版面**：桌機、平板、手機與短螢幕筆電皆經實測調整，無橫向溢出。
- **無障礙與細節**：`aria-label`、對話框焦點管理、`aria-live` 播報、鍵盤操作、`prefers-reduced-motion` 降低動態效果。
- **離線自給**：字型與圖示全部內建，不依賴任何 CDN 或第三方套件。

## 快速開始

不需要安裝任何依賴，也不需要建置步驟。

### 方法一：直接開啟

在檔案總管中雙擊 `index.html`，即可用瀏覽器直接遊玩。

### 方法二：本機靜態伺服器（建議）

若想更接近實際部署環境，可在專案資料夾執行任一靜態伺服器：

```bash
# Python 3
python -m http.server 8000

# 或 Node.js
npx serve .
```

再開啟 <http://localhost:8000>。

## 操作方式

| 動作 | 桌機 | 手機 |
| --- | --- | --- |
| 移動方向 | `↑` `↓` `←` `→` 或 `W` `A` `S` `D` | 點擊畫面上的方向按鈕，或在遊戲區滑動 |
| 開始遊戲 | `Enter`、`Space` 或點擊「開始遊戲」 | 點擊「開始遊戲」 |
| 暫停 / 繼續 | `Space`、`P`、`Esc` 或點擊「暫停 / 繼續」 | 點擊「暫停 / 繼續」按鈕 |
| 重新開始 | `R` 或點擊「重新開始」 | 點擊「重新開始」按鈕 |
| 音效開關 | 右上角音效按鈕 | 右上角音效按鈕 |

> 方向鍵與 WASD 在遊戲進行中才有效；不能直接反方向移動，但連續轉向會排入最多 2 筆佇列，在下一格依序執行。

## 遊戲規則

- **能量核心**：每顆 +10 分，蛇身 +1 格。
- **速度提升**：每吃 3 顆提升 1 級，最高 LV.8。
- **移動間隔公式**：`max(64, 160 - 已吃顆數 × 4)` 毫秒 / 格。
  - 初始 160 ms / 格（約 6.25 格 / 秒）。
  - 最快 64 ms / 格（約 15.6 格 / 秒）。
- **碰撞判定**：撞牆或撞到自己的身體即結束；若蛇尾在本回合移開，走進該格不算碰撞。
- **最高分**：儲存在 `localStorage` 的 `neon-snake.best`；音效偏好儲存在 `neon-snake.sound`。
- **Game Over**：顯示最終分數與最高紀錄；刷新紀錄時會出現「NEW RECORD 新紀錄！」徽章。

## 專案結構

```text
neon-snake/
├── index.html              # 頁面結構、內嵌 SVG 圖示、開始 / 暫停 / 結束畫面
├── style.css               # 深色霓虹主題、響應式版面、動畫
├── game.js                 # 遊戲邏輯、Canvas 繪製、輸入、音效、儲存
├── favicon.svg             # 網站圖示
├── preview.png             # 桌機版預覽圖
├── preview-mobile.png      # 手機版預覽圖
├── LICENSE                 # MIT 授權
├── README.md
└── assets/
    └── fonts/
        ├── orbitron-latin.woff2
        ├── rajdhani-500-latin.woff2
        ├── rajdhani-600-latin.woff2
        ├── rajdhani-700-latin.woff2
        ├── OFL-Orbitron.txt
        └── OFL-Rajdhani.txt
```

## 技術細節

- **零依賴前端**：單一 HTML + CSS + 原生 JavaScript（`'use strict'`），無框架、無建置工具。
- **Canvas 2D 渲染**：
  - 邏輯畫布 720 × 720，24 × 24 格、每格 30 單位。
  - 依裝置像素比調整實際解析度（上限 DPR 2），配合 `ResizeObserver` 保持清晰。
  - 以 `requestAnimationFrame` + 累積時間步進，蛇身移動使用 `prevSnake` 做位置插值，視覺更流暢。
- **遊戲狀態機**：`idle` / `running` / `paused` / `gameover`，中央 overlay 依狀態切換畫面並管理焦點。
- **輸入佇列**：`queueDirection()` 過濾同向與反向指令，最多暫存 2 筆轉向。
- **音效**：Web Audio API 即時以振盪器與增益節點合成，不使用外部音檔；首次互動時才建立 `AudioContext`。
- **視覺效果**：粒子、擴散環、浮動 +10、吃到食物閃白、螢幕震動、速度升級動畫；支援 `prefers-reduced-motion`。
- **CSS 容器查詢單位**：overlay 字級與間距使用 `cqw`，跟著棋盤尺寸等比縮放，小螢幕也不破版。
- **無外部請求**：Orbitron 與 Rajdhani 以 `@font-face` 自架，中文使用系統字型堆疊（Noto Sans TC、Microsoft JhengHei、PingFang TC 等）。

## 自訂設定

想調整難度或外觀，可修改以下位置：

| 位置 | 常數 / 變數 | 預設值 | 說明 |
| --- | --- | --- | --- |
| `game.js` | `COLS` / `ROWS` | `24` / `24` | 棋盤格數（需與 CSS 視覺比例搭配） |
| `game.js` | `BASE_TICK` | `160` | 初始每格移動間隔（毫秒） |
| `game.js` | `MIN_TICK` | `64` | 最快每格移動間隔（毫秒） |
| `game.js` | `TICK_STEP` | `4` | 每吃一顆減少的間隔（毫秒） |
| `game.js` | `FOOD_SCORE` | `10` | 每顆能量核心得分 |
| `game.js` | `FOODS_PER_LEVEL` | `3` | 每幾顆提升 1 級速度 |
| `game.js` | `MAX_LEVEL` | `8` | 最高速度等級 |
| `style.css` | `:root` 變數 | — | 霓虹配色、字型、圓角與背景 |

## 瀏覽器相容性

需要支援以下能力的現代瀏覽器：

- Canvas 2D、`ResizeObserver`、Web Audio API
- CSS Container Queries（`cqw` 單位）
- ES2020 語法

已於桌面版 Chrome 實測（1920×1080、1440×940、1280×720、1366×650、1024×700）與行動版模擬（390×844、360×740、320×568、768×1024），涵蓋鍵盤、滑鼠、觸控與滑動操作。建議使用最新版 Chrome、Edge、Firefox 或 Safari。

## 部署到 GitHub Pages

1. 在 GitHub 建立新的 repository。
2. 將 `neon-snake/` 資料夾**內的檔案**放到 repository 根目錄（`index.html` 必須在根目錄）並推送：
   ```bash
   cd neon-snake
   git init
   git add .
   git commit -m "feat: Neon Snake web game"
   git branch -M main
   git remote add origin https://github.com/<你的帳號>/<repo-name>.git
   git push -u origin main
   ```
3. 進入 repository 的 **Settings → Pages**，Source 選擇 **Deploy from a branch**，Branch 選 `main`、資料夾選 `/ (root)`，儲存。
4. 稍候片刻即可透過 `https://<你的帳號>.github.io/<repo-name>/` 遊玩。

## 授權與字型

- 本專案程式碼與美術以 [MIT License](LICENSE) 釋出。
- 內嵌字型 [Orbitron](https://fonts.google.com/specimen/Orbitron) 與 [Rajdhani](https://fonts.google.com/specimen/Rajdhani) 採用 SIL Open Font License 1.1，授權文件位於 `assets/fonts/`。
