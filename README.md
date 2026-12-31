# 照片去背合成助手

獨立單檔離線網頁。來源：LYWU 705866f6d8a887d301d3ecd13ff5c8558a97aa25 的「照片去背合成助手.html」，原始 blob fb12bc447e3d5396e3af43abaa52332a3448fcd7。只存一份可下載 index.html；沒有新增或上傳照片。原功能包括背景／前景匯入、點選及筆刷修邊、本機 AI、合成調整、PNG/JPG 匯出。

## 原有本機 AI 資產及授權

保留未改動的 MediaPipe Tasks Vision 0.10.32 與 MagicTouch v1 本機模型；附 Apache-2.0 授權全文與 attribution 於單檔 HTML。Runtime package 官方 [npm metadata](https://registry.npmjs.org/@mediapipe%2ftasks-vision/0.10.32) license Apache-2.0；以 [package file metadata](https://data.jsdelivr.com/v1/package/npm/@mediapipe/tasks-vision@0.10.32/flat) 逐項核對既有內嵌 JS/WASM 完全相同 SHA256。MagicTouch [官方模型](https://storage.googleapis.com/mediapipe-models/interactive_segmenter/magic_touch/float32/1/magic_touch.tflite) 版本 1、generation 1683146867404767，官方 HEAD bytes 6227884、MD5 3b1295f91561c13956cb422f714e2d07 與現有內嵌模型一致；[Google 2023 v1 Model Card](https://storage.googleapis.com/mediapipe-assets/Model%20Card%20MagicTouch.pdf) Apache-2.0，Valentin Bazarevsky / Ben Hahn。未重新下載這些大檔。

| component | bytes | SHA256 |
|---|---:|---|
| vision_bundle.mjs | 137160 | de83c48ff329717a27aeb528d5ef5f47f077c628a5302dc483aca5b513e7464b |
| vision_wasm_nosimd_internal.js | 204669 | 9f8fc960e363f0fb2f42f7937b97ae9cf9a5630490f71031fa90caa9bb121938 |
| vision_wasm_nosimd_internal.wasm | 10647962 | 924274fcd5ac8985f6570a8573e7971b7bd2d580ba1b8f3beb0ba8f95db6347c |
| magic_touch.tflite | 6227884 | e24338a717c1b7ad8d159666677ef400babb7f33b8ad60c4d96db4ecf694cd25 |

在裝置本機做合成編輯，僅使用自己有權處理的圖片；不作身分辨識、監控或安全判斷。預定 GitHub Pages，必須在 PR 最新 CI 實測綠燈與發布驗收後才指向新入口。原入口保留。SOP 位於 site/sop/，圖示為實際合成介面；GitHub Actions run 52092262333 head 148983f372183de33bd893307b0d9a74c67e1125 artifact 17968493311（ZIP SHA256 188fde26c8bae253aa7c57730cf95c7ef2832d3d21d6b0e67d9158685f4c8be0）。原始下載與匯出測試均為合成資料。

手機實測：GitHub Actions run 52096902386、head d7f8773894214a95377ff3372f70502f935e8b9a、macOS ARM / iPhone 13 WebKit、artifact 17971395684（ZIP SHA256 f28cf9c64425b17936c87f17fae52e1fc111cf233064957f9a230bd672df3312），五張實際合成截圖；實際內嵌 AI 分割、PNG/JPG 匯出及離線單檔驗收成功。保留既有四張桌面實測原圖，各步以紅框標註。

圖文 SOP：原始桌面與手機合成實測 PNG 不變；以實際截圖像素範圍裁切並以 5px 紅框標註各自操作項目。電腦操作／手機操作直接顯示，手機 375、390、430px 寬度以實際 WebKit 驗證裁切、紅框位置、厚度、可讀尺寸和整頁無橫向溢出；完整原圖可另開。

手機相容性驗收：實際 Playwright iPhone WebKit 與 Android Pixel Chromium 模擬裝置，沿用完整操作測試，另外在 320、375、390、430px 直向及 844×390 橫向實際操作，確認頁面、對話框、圖片或表格內部捲動；清楚區分裝置模擬與實體手機。

手機 Safari 相容性維持 Playwright 1.58.2 WebKit、macOS ARM 與 iPhone 13 模擬視窗，並非實體 iPhone。已實測 Ubuntu 24.04／Linux WebKit 於原內嵌 AI 執行階段回報 graphics failure（run 52103692613）；原模型使用 CPU 推論但仍需要 WebGL 影像處理，故該環境不取代原 ARM 必要測試。完整實際 AI、離線單檔、相容性與 CSP 圖文測試均保留。

## 網頁優先顯示與完整離線下載
GitHub Pages 發布時由同一原始 `site/index.html` 產出輕量首頁與原檔位元不變的 `offline.html`。使用者可按「下載完整離線版」保留原來零外連的單檔工具。首頁在背景以唯一固定同站 GET 載入原檔的四項 AI 資產，不送出圖片；原一般網路封鎖守衛與模型原始位元保留。首次極快操作 AI 時可能需等待背景下載，畫面顯示下載狀態。簡單去背不必等模型；沒有壓低模型或圖片解析度。CI 同時驗證新的 hosted 路線及完整離線檔。
