# 江岸 · 视觉辅助复核系统

**SAIG #08 · Windows x64 · 本地静态图片 · 仅供人工复核**

导入单张照片核对是否携带超大封装包裹，或用同机位等间隔静态图片组，查看同一位置的全脸遮挡是否持续达到阈值。系统不做人脸识别、身份比对或服装风格分类，不接入摄像头，不自动处置。

[下载 Windows 便携版](https://github.com/wangqianhui1314520-oss/JiangAn-SAIG08/releases/latest) · [一页说明](一页说明.pdf) · [五分钟演示](五分钟演示.txt) · [测试记录](docs/stress.txt)

![全脸遮挡时间轴与人工复核](docs/screens/04-sequence.png)

## 第一次使用

1. 在 **Releases** 下载 `JiangAn08-Windows-x64.zip`，完整解压到可写目录。GitHub 的 **Source code** 仅含源码和演示材料。
2. 如果没有权重，先运行 **准备模型.bat**。它只下载官方 Qwen3-VL 的两份 GGUF（共约 3.34 GB），支持分块续传和 SHA-256 校验。已有模型可放进 `models/` 后运行同一脚本校验。**含权重的现场离线包可跳过这一步。**
3. 断网也可双击 **一键启动.bat**，保留窗口并等待“模型就绪”。浏览器未打开时访问 `http://127.0.0.1:18008/`。可用 **CPU启动.bat** 改为 CPU 推理，速度会慢一些。
4. 根据引导设置值班时段，**手动**打开提示开关。选“街口搬运”与“纸箱在旁”做对照；选“树荫小巷 · 连拍”查看停留线索。完成后关闭提示，在命令行按 Ctrl+C 退出。

![首次访问的四步引导](docs/tutorial.png)

引导不会开启检测。可用左右方向键翻页、Esc 跳过；完成或跳过的状态仅保存在当前浏览器，右上角 **？ → 重看新手引导** 可随时重放。浏览器禁用本地存储时，刷新后可能再次显示引导。

**建议配置**：Windows 11 x64、16 GB 内存、支持 Vulkan 的 8 GB 独显、至少 9 GB 可用空间、当前版本 Chrome 或 Edge。实测平台为 i7-12700H / RTX 3070 Laptop 8 GB。实际耗时随显卡功耗、内存占用、输入尺寸和目标数变化。

## 判断依据与局限

- 提示每次启动默认关闭。时段可跨午夜，含开始、不含结束；修改配置、手动关闭和到期会使在途任务失效。下一时段仍须手动开启。
- 单张图片可以标出全脸面具候选，但不能证明停留。图片组只按明确的拍摄间隔计算，默认阈值 30 秒；请核对文件名顺序、机位及采样间隔。检测框位置相近不是身份确认，采样之间的情况未知。
- 包裹需有携带证据及完整人体参照，按画面中包裹长边与人体框高度之比估算，默认阈值 60%。不推测包裹内容。每图每类仅返回一个主要候选，复杂多人场景、透视和遮挡可能引起误判。
- 一次最多导入 25 张 JPG / PNG，每张不超过 20 MB。导入图片仅做本地处理。复核记录、时间与框保存在 `.local/`，最多 200 条，可清空；不落盘保存用户原图。
- 演示图均由 AI 生成。请勿使用真实监控图片。现场换图应使用已获准使用的图片，不向云端提交真实照片。

## 测试与复现

| 测试 | 覆盖范围 | 记录 |
| --- | --- | --- |
| 功能边界 | 时段、重启、连续性、重复图、比值、迟到结果 | [28 项检查](docs/rules-test.txt) |
| 规则与压力 | 368,640 个时刻、20,000 组随机输入、16 线程、1,700 次本机 HTTP 请求 | [压力日志](docs/stress.txt) |
| 首次引导 | 8 种窗口尺寸 × 4 条浏览器路径，检查禁用存储、刷新、跳过与重放 | [32 个场景](docs/onboarding-test.txt) |
| 视觉模型 | 60 张合成图、36 例，含 30 个正常案例，误提示 0/30 | [汇总](docs/metrics.json) · [逐例结果](docs/selftest.json) |

压力脚本用固定推理替身，仅测试服务与规则，不计入视觉准确率。模型自测包含开发和演示样本，连拍时间轴为模拟值；同一组只计一次。小样本成绩不是现场准确率保证。详见[素材来源及分组](samples/来源与测试约定.md)。

用 Windows 成品包运行下列命令。先退出工作台，再分别运行模型测试，以免竞争显存。测试使用独立临时数据库。

```powershell
.\runtime\python.exe -X utf8 -s -B tests\check.py
.\runtime\python.exe -X utf8 -s -B tests\stress.py
.\runtime\python.exe -X utf8 -s -B tests\evaluate.py
.\runtime\python.exe -X utf8 -s -B tests\soak.py
```

若要从源码开发，将同版本便携包中的 `runtime/` 和 `bin/` 复制到源码根目录，再运行准备模型脚本。前端无需构建。浏览器回归测试另需安装 Playwright 的开发版 Python 和 Chrome：`python tests/onboarding.py`。

## 模型与依赖

- [Qwen3-VL-4B-Instruct-GGUF](https://huggingface.co/Qwen/Qwen3-VL-4B-Instruct-GGUF)：Q4_K_M 与 F16 视觉投影，Apache-2.0。
- [llama.cpp b13435](https://github.com/ggml-org/llama.cpp/releases/tag/b13435)：Vulkan / CPU，MIT。
- Python 3.14、FastAPI、Uvicorn、Pillow、SQLite；所有推理均在本机完成。详见[来源、哈希与许可](licenses/NOTICE.txt)和成品包内的 `runtime/VERSIONS.md`。

