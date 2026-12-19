# 江岸 · #08 特殊装束与遮面提示 · 评委导览

> 图片/视频帧 → Grounding DINO 开放词检测 + Qwen3-VL 4B 语义复核 → 规则融合 → 遮面/大件候选提示 → 人工复核。

## 一、评委速览

| 检查项 | 状态 | 说明 |
| --- | --- | --- |
| 📱 手机适配 | ✅ 达标 | viewport + `web/app.css` 多档 `@media` 断点（窄屏单列） |
| 🌗 白色 / 深色双主题 | ✅ 达标 | 默认浅色，右上角「深色/浅色」按钮切换（`web/theme.js` + `web/app.css` 的 `html[data-theme="dark"]` 变量覆盖） |
| 🐙 提交到 GitHub | ✅ 达标 | 即本仓库（公开；大权重在 Release `Shixun09-SAIG` v1.0.0，`补全模型权重.cmd` 自动校验下载） |
| 🧾 代码管理 | ✅ 达标 | Git 提交历史完整 |
| 🖥️ 前后端分离 | ✅ 达标 | 前端 `web/` 静态页（HTML/CSS/JS）+ 后端 `app/server.py` JSON API |
| 🗄️ 数据库 | ✅ 达标 | SQLite（`.local/` 下复核台账，仅保留最近 200 条；`.local/` 不入库） |
| 🤖 AI 模型声明 | ✅ 已写明 | ① Grounding-DINO-tiny（ONNX UINT8 量化开放词检测，Apache-2.0）；② Qwen3-VL-4B-Instruct（GGUF Q4_K_M，本地 llama.cpp 推理，Apache-2.0）。**均为上游预训练模型，未再训练、未微调、未改动权重**（见 `licenses/Grounding-DINO-NOTICE.txt`、` licenses/Qwen-Apache-2.0.txt`） |
| 🎬 演示视频 | ⚠️ 未提供独立录屏文件 | `docs/一页说明.html`、`docs/实测.md`、`docs/v2/` 记录与截图，可本机复现 |

## 二、项目亮点

- **双本地模型协同**：Grounding DINO 负责「找到什么」（遮面/口罩/头盔/大件行李等开放词框），Qwen3-VL 4B 负责「复核语义」，`app/fusion.py` 融合两路证据，`app/rules.py` 产出遮面/大件候选。
- **纯本地离线**：llama.cpp + ONNX Runtime 全在本机；提供 `CPU启动.bat` 兜底（无独显时也可跑）。
- **复核台账**：结构化记录写入本机 SQLite，保留最近 200 条；支持人工改判。
- **合规边界**：不做人脸识别与身份比对；「遮面/大件」只作提示线索，必须人工复核，不自动定性处置。

## 三、真实素材实测记录（如实披露）

| 素材（真实新闻/图库照片，单图模式） | 结果 |
| --- | --- |
| 遮面照 6 张 | **检出 5/6**（漏 1 张模糊 CCTV 画面） |
| 大件行李照 6 张 | **告警 3/6**（2 张携带关系证据不足被融合为冲突、1 张面积占比 32% < 阈值 60%） |
| 正常负例 4 张 | **误报 0/4**；但 1 张包裹正例被额外标出「遮面候选」 |

> 说明：以上为终测真实结果，未达 100%，已如实列出漏检原因。

## 四、文件清单与说明

| 文件 / 目录 | 说明 |
| --- | --- |
| `README.md` | 本评委导览 + 原使用说明 |
| `一键启动.bat` `CPU启动.bat` `start.cmd` | Windows 启动入口（GPU 默认 / 纯 CPU 兜底） |
| `app/server.py` | 本机 HTTP 服务：静态页 + `/api/*` 接口 + SQLite 台账（`.local/`） |
| `app/vision.py` | 双模型调用：Qwen3-VL（GGUF，llama.cpp）提示词/复核 + Grounding DINO ONNX |
| `app/grounding.py` | Grounding DINO 推理封装（开放词检测框与分数） |
| `app/fusion.py` | 两路模型结果融合（冲突判定、证据强度） |
| `app/rules.py` | 遮面 / 大件规则：面积占比阈值、携带关系、告警文案 |
| `app/engine.py` | 流程编排（加载模型、逐图分析、写台账） |
| `web/index.html` `web/app.css` `web/app.js` | 前端页面、样式（响应式 + 深色主题变量）、交互；`web/theme.js` 主题切换 |
| `补全模型权重.cmd` + `tools/` | 从 Release 校验下载大权重（Qwen3VL 2 分卷、mmproj、Grounding-DINO-tiny） |
| `samples/` | 演示样例图（a/b/c 组） |
| `docs/` | `一页说明.html`、`实测.md`、`metrics.json`、`outfit-regression.json`、`v2/`（对比/人工标注/冒烟与截图 `v2/screens/`） |
| `licenses/` | Qwen Apache-2.0、Grounding-DINO NOTICE、llama.cpp MIT 等 |

## 五、截图与看板

真实界面与记录截图位于 `docs/v2/screens/`（评测截图）与 `docs/07-handoff.png`（交接示意），评委可按 README 的 `一键启动.bat` 打开 `http://127.0.0.1:19008/` 现场复现遮面/大件提示与复核台账。

---

<!-- ===== 以下为原 README 正文 ===== -->

# 江岸 · #08 特殊装束与遮面提示

Windows 11 x64，建议 16 GB 内存、Vulkan 8 GB 独显、可用空间 10 GB。显存紧张时可选 CPU启动.bat。浏览器访问 http://127.0.0.1:19008/ 。
完整解压，双击一键启动.bat 或 start.cmd，保留命令行窗口；退出按 Ctrl+C。只在导师席使用合规静态图：授权公开图、合成图、本人同意的自摄图。禁止真实监控。仅提示，需人工复核；不识别人脸，不比对身份，不自动处置。仅由本机 19000 嵌入并手动点击发送时转交 JPEG 缩略图和摘要。原始图片不上传云端。

## 工作台
启动默认关闭。综合模式先点「加载本地双模型」。设置含当前时间的值班时段；含起点、不含终点，可跨午夜。模型就绪后手动开启。时段结束或配置变化后需再次开启。不可按服装风格、民族或宗教打标签。
导入单张 JPG/PNG 核对大件；头套、面具单图只作候选。连续图按实际间隔 1–10 秒录入，同机位、按编号排序、2–25 张，默认连续跨度 30 秒。不证明为同一对象。可框选复核，大件请框进足部及物件。对照原图后记录误提示、漏提示或证据不足。.local 只保留最近 200 条结构化记录及设置。关闭后停止交接，已发记录在综合端管理。

关键截图 docs/v2/screens/01-default、02-full、03-crop、05-dwell、06-review（沿用 2.0 同功能截图），另附 2.1 综合移交 docs/07-handoff.png。详见 docs/实测.md。模型与许可见 licenses/NOTICE.txt、Grounding-DINO-NOTICE.txt。合成图及来源见 samples/。

## GitHub 仓库与模型权重

- 仓库内已含代码、Windows 运行时、`bin/` 推理后端的全部 DLL/EXE 与小文件；3 个超出 GitHub 单文件 100 MiB 限制的本地模型权重不直接进 Git：
  - `models/Qwen3VL-4B-Instruct-Q4_K_M.gguf`（2,497,281,664 字节，SHA-256 `66358cb1…0a0a`）
  - `models/mmproj-Qwen3VL-4B-Instruct-F16.gguf`（836,180,256 字节，SHA-256 `256f3a43…5331`）
  - `models/grounding-dino-tiny/model.onnx`（203,824,675 字节，SHA-256 `70bf2d33…c03c9`）
- 以上三个文件与 GitHub 账号 `wangqianhui1314520-oss` 的 `Shixun09-SAIG` Release `v1.0.0` 资产逐字节一致（SHA-256 相同）。克隆本仓库后双击 **`补全模型权重.cmd`** 即可从 GitHub Release 下载分卷、合并并逐项校验 SHA-256；也可手动下载后按上面路径放入 `models/`。
- `models/` 下的三个权重在本地交付目录中为符号链接，复制到其他机器时请复制实际文件或使用 `补全模型权重.cmd` 重新获取。
