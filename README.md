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
