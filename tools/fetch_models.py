"""One-time, resumable Windows setup. Reads only model files and their download cache."""
import argparse
import hashlib
import http.client
import os
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
import shutil
import sys
import tempfile
import threading
import urllib.request

ROOT = Path(__file__).resolve().parent.parent / "models"
MODELS = (
    ("Qwen3VL-4B-Instruct-Q4_K_M.gguf", 2497281664,
     "66358cb18bb6b3b1b6675aa412c7a88ef01d228f481184d13668e5201c730a0a"),
    ("mmproj-Qwen3VL-4B-Instruct-F16.gguf", 836180256,
     "256f3a43bd4205ffef48d6b92715e1e70b5b0e9aef06522584967513a9985331"),
)
SOURCES = {
    "modelscope": "https://modelscope.cn/models/Qwen/Qwen3-VL-4B-Instruct-GGUF/resolve/master/",
    "hf": "https://huggingface.co/Qwen/Qwen3-VL-4B-Instruct-GGUF/resolve/main/",
}
CHUNK = 4 * 1024 * 1024
THREAD = threading.local()


class HTTPSRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not newurl.startswith("https://"):
            raise OSError("仅允许 HTTPS 下载。")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def checked(path, size, expected):
    if not os.path.lexists(path):
        return False
    if path.is_file() and not path.is_symlink() and path.stat().st_size == size:
        with path.open("rb") as f:
            if hashlib.file_digest(f, "sha256").hexdigest() == expected:
                return True
    raise ValueError(f"{path.name} 已存在但与官方文件不一致。已保留原件，请先移走该文件再试。")


def fetch_range(source, name, start, end, size):
    """Never buffer a full-file 200 response. Never forward any local image data."""
    url = SOURCES[source] + name
    if not hasattr(THREAD, "client"):
        THREAD.client = urllib.request.build_opener(HTTPSRedirect())
        THREAD.urls = {}
    req = urllib.request.Request(THREAD.urls.get(url, url), headers={
        "Range": f"bytes={start}-{end}", "Accept-Encoding": "identity",
        "User-Agent": "JiangAn08-ModelSetup/1.0",
    })
    try:
        with THREAD.client.open(req, timeout=35) as res:
            if res.status != 206 or res.headers.get("Content-Range") != f"bytes {start}-{end}/{size}":
                raise OSError("服务器未按指定范围返回数据")
            data = res.read(end - start + 2)
            if len(data) != end - start + 1:
                raise OSError("分块不完整")
            if source == "modelscope":
                THREAD.urls[url] = res.geturl()
            return data
    except Exception:
        THREAD.urls.pop(url, None)
        raise


def publish(temp, dest):
    # Windows rename fails if the destination has appeared. Do not use replace().
    if os.name == "nt":
        temp.rename(dest)
    else:
        os.link(temp, dest)
        temp.unlink()


def download(target, size, expected, source):
    cache = target.parent / (".ja08-" + expected[:16])
    cache.mkdir(exist_ok=True)
    if cache.is_symlink() or cache.resolve().parent != target.parent.resolve():
        raise ValueError("模型缓存路径异常，请检查 models 文件夹。")
    parts = []
    pending = []
    missing = 0
    for start in range(0, size, CHUNK):
        end = min(start + CHUNK, size) - 1
        path = cache / f"{start:010d}.block"
        parts.append(path)
        if path.is_symlink():
            raise ValueError("缓存分块异常，请检查模型缓存。")
        if not path.exists() or path.stat().st_size != end - start + 1:
            pending.append((path, start, end))
            missing += end - start + 1
    if shutil.disk_usage(target.parent).free < missing + size + 64 * 1024**2:
        raise OSError(f"磁盘空间不足，请至少腾出 {(missing + size) / 10**9 + .1:.1f} GB 可用空间。")

    stop = threading.Event()
    def save(part):
        path, start, end = part
        for attempt in range(6):
            if stop.is_set():
                return
            try:
                data = fetch_range(source, target.name, start, end, size)
                break
            except (OSError, http.client.HTTPException) as exc:
                if attempt == 5:
                    raise OSError(f"下载中断（{type(exc).__name__}）。请检查网络并重新运行，已完成的分块会保留。") from None
                stop.wait(attempt + 1)
        with tempfile.NamedTemporaryFile(dir=cache, delete=False) as f:
            f.write(data)
        Path(f.name).replace(path)

    completed = len(parts) - len(pending)
    print(f"{target.name}  ·  {source}  ·  已有 {completed}/{len(parts)} 块", flush=True)
    with ThreadPoolExecutor(max_workers=8) as pool:
        try:
            jobs = [pool.submit(save, part) for part in pending]
            for job in as_completed(jobs):
                job.result()
                completed += 1
                if completed % 8 == 0 or completed == len(parts):
                    print(f"  {completed/len(parts):6.1%}  ·  {completed}/{len(parts)}", flush=True)
        finally:
            stop.set()
    print("正在合并并校验 SHA-256…", flush=True)
    temp = None
    try:
        with tempfile.NamedTemporaryFile(dir=cache, delete=False) as out:
            temp = Path(out.name)
            for path in parts:
                with path.open("rb") as part:
                    shutil.copyfileobj(part, out, CHUNK)
        with temp.open("rb") as f:
            if temp.stat().st_size != size or hashlib.file_digest(f, "sha256").hexdigest() != expected:
                raise ValueError(f"校验未通过，未安装。请移走 models/{cache.name} 缓存文件夹后重新下载。")
        publish(temp, target)
    finally:
        if temp is not None:
            temp.unlink(missing_ok=True)
    for path in parts:
        path.unlink(missing_ok=True)
    try:
        cache.rmdir()
    except OSError:
        pass


def main():
    parser = argparse.ArgumentParser(description="校验并下载江岸 08 的两份官方 Qwen3-VL 模型文件。")
    parser.add_argument("--check", action="store_true", help="只做本地校验，不下载。")
    parser.add_argument("--source", choices=tuple(SOURCES), default="modelscope", help="下载源。hf 为 Hugging Face。")
    args = parser.parse_args()
    print("江岸 08  |  模型准备\n首次下载约 3.34 GB；建议预留 6 GB 可用磁盘。已有模型只做本地校验。", flush=True)
    ROOT.mkdir(exist_ok=True)
    missing = []
    for name, size, expected in MODELS:
        if checked(ROOT / name, size, expected):
            print(f"校验通过：{name}", flush=True)
        else:
            missing.append((name, size, expected))
    if missing and args.check:
        raise ValueError("缺少：" + "、".join(m[0] for m in missing))
    for name, size, expected in missing:
        download(ROOT / name, size, expected, args.source)
        print(f"下载并校验通过：{name}", flush=True)
    print("两份模型已就绪，可以断网并双击「一键启动.bat」。")


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        sys.exit("已停止。再次运行可继续。")
    except (OSError, ValueError) as exc:
        sys.exit(f"模型准备未完成：{exc}")
