"""本地压力回归。使用隔离数据库、模拟时钟和固定推理替身，不加载模型。

命令：runtime/python.exe -X utf8 -s -B tests/stress.py
HTTP 测试只连接本进程绑定的 127.0.0.1 随机端口，不访问值班服务。
"""
import base64
import io
import json
import os
import random
import socket
import sys
import tempfile
import threading
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from datetime import datetime, timedelta
from http.client import HTTPConnection
from itertools import groupby
from pathlib import Path
from types import SimpleNamespace

import uvicorn
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "app"))
from rules import decide, read_frame, window

HOST = "127.0.0.1"
SEED = 20261218
THREADS = 16


def check(ok, message):
    if not ok:
        raise AssertionError(message)


def check_intervals(rng):
    """Compare wall-clock membership and the actual expiration date with modular arithmetic."""
    windows = [(0, 1), (0, 1439), (1439, 0), (22*60, 2*60), (480, 720), (720, 480)]
    windows += [tuple(rng.sample(range(1440), 2)) for _ in range(250)]
    for index, (a, b) in enumerate(windows):
        cfg = {"start": "%02d:%02d" % divmod(a, 60), "end": "%02d:%02d" % divmod(b, 60)}
        base = datetime(2028, 2, 29) if index % 2 else datetime(2026, 12, 31)
        for minute in range(1440):
            now = base + timedelta(minutes=minute, seconds=59, microseconds=999999)
            inside = (minute - a) % 1440 < (b - a) % 1440
            expected = base + timedelta(minutes=b, days=int(minute > b)) if inside else None
            check(window(now, cfg) == expected, (cfg, now, expected))
    print(f"PASS 时段 256 × 1440 = {len(windows)*1440}，含跨午夜、跨年和闰日", flush=True)


def check_sequences(rng):
    """Independent oracle: longest run at one of two far-apart positions."""
    # Keep strips of stationary evidence, with interruption, movement and parcel-only inputs.
    choices = {}
    for x in (0, 100, 700):
        for width in (0, 359, 360, 480):
            obs = dict(cover="full" if x else "none", mask=[x, 80, x+80, 180],
                       carrying="yes" if width else "no", package=[240, 200, 240+width, 330],
                       person=[250, 100, 650, 700], complete=True)
            frame = read_frame(obs, 600, 600, .6)
            check(frame["mask"] == bool(x) and frame["parcel"] == bool(width), obs)
            choices[x, width] = frame
    for i in range(20000):
        size, step = rng.randint(1, 25), rng.randint(1, 10)
        threshold = rng.choice((10, 30, 120, rng.randint(10, 120)))
        positions, widths = [], []
        for _ in range(size):
            positions.append(rng.choice((0, 100, 700)) if not positions or rng.random()<.26 else positions[-1])
            widths.append(rng.choice((0, 0, 0, 0, 359, 360, 480)) if i % 2 else 0)
        longest = max((len(list(run))-1 for x, run in groupby(positions) if x), default=0) * step
        expected = (["dwell"] if longest >= threshold else []) + (["parcel"] if max(widths) >= 360 else [])
        result = decide([choices[k] for k in zip(positions, widths)], step,
                        {"dwell": threshold, "ratio": .6})
        check(result["span"] == longest and result["alerts"] == expected,
              (i, positions, widths, step, threshold, longest, result["alerts"], expected))
        check(result["review"] == ("待复核" if expected else "无需复核"), i)
    print("PASS 固定随机种子 20000 组输入，逐组比对停留跨度、提示集合和复核状态", flush=True)


def image(gray, size=(96, 96)):
    stream = io.BytesIO()
    Image.new("RGB", size, (gray,)*3).save(stream, "PNG")
    return "data:image/png;base64," + base64.b64encode(stream.getvalue()).decode("ascii")


class Clock:
    value = datetime(2026, 12, 31, 23, 20)

    @classmethod
    def now(cls):
        return cls.value


class InferenceFixture:
    """Only the expensive model call is faked. PNG decode, rules, HTTP and SQLite stay real."""
    def __init__(self):
        self.entered = threading.Event()
        self.release = threading.Event()
        self.release.set()
        self.calls = 0
        self.carry = True

    def __call__(self, item, url, key, ratio):
        self.calls += 1
        self.entered.set()
        check(self.release.wait(45), "测试替身等待超时")
        _, w, h, _ = item
        return read_frame(dict(cover="full", mask=[450, 100, 550, 210],
                               carrying="yes" if self.carry else "no", complete=True,
                               person=[300, 50, 700, 950], package=[100, 250, 900, 500]),
                          w, h, ratio)


@contextmanager
def isolated_server(stage):
    # Reserve the loopback socket before importing the server; no race with another app.
    with socket.socket() as sock:
        sock.bind((HOST, 0))
        port = sock.getsockname()[1]
        os.environ.update(JA08_DATA=str(stage), JA08_PORT=str(port))
        import server
        check(server.DB.parent.resolve() == stage.resolve(), "未隔离数据库")
        fixture = InferenceFixture()
        server.datetime = Clock
        server.analyze_one = fixture
        server.worker = SimpleNamespace(ready=True, message="本地压力测试替身", engine="fixture",
                                        url="", key="")
        # Disable lifespan to prevent launching a model worker on any host.
        config = uvicorn.Config(server.app, host=HOST, port=port, loop="asyncio", http="h11",
                                ws="none", lifespan="off", access_log=False, log_level="error")
        runner = uvicorn.Server(config)
        thread = threading.Thread(target=runner.run, kwargs={"sockets": [sock]}, daemon=True)
        thread.start()
        try:
            deadline = time.monotonic() + 20
            while not runner.started:
                check(thread.is_alive() and time.monotonic() < deadline, "本进程测试服务启动失败")
                time.sleep(.02)
            yield port, fixture, server
        finally:
            fixture.release.set()
            runner.should_exit = True
            thread.join(15)
            check(not thread.is_alive(), "测试服务未退出")


def check_http(port, fixture, server):
    counts, times, count_lock = Counter(), [], threading.Lock()

    def api(route, data=None, status=200):
        conn = HTTPConnection(HOST, port, timeout=30)
        body = json.dumps(data).encode() if data is not None else None
        started = time.perf_counter()
        try:
            conn.request("GET" if data is None else "POST", "/api/" + route, body,
                         {"Content-Type": "application/json"})
            response = conn.getresponse()
            raw = response.read()
            with count_lock:
                counts[response.status] += 1
                times.append((time.perf_counter() - started)*1000)
            check(response.status == status, (route, response.status, status, raw[:160]))
            return json.loads(raw)
        finally:
            conn.close()

    imgs = [image(i) for i in range(90,115)]
    single = {"images": imgs[:1]}
    seq = {"mode": "sequence", "images": imgs, "interval": 5}
    check(not api("status")["enabled"] and api("history") == [], "首次运行")
    api("analyze", single, 409)
    api("settings", {"start":"22:00", "end":"02:00"})
    api("settings", {"enabled":True})
    check(not server.Shift().check()["enabled"], "新会话不能沿用开启状态")
    bad_cfg = [dict(start="24:00"), dict(end="02:60"), dict(start="02:00"),
               dict(dwell=9), dict(dwell=121), dict(dwell=True), dict(ratio=.29999),
               dict(ratio=1.01), dict(enabled=1), dict(enabled="true"), dict(bad=True)]
    for cfg in bad_cfg:
        api("settings", cfg, 400)
    check(api("status")["enabled"], "错误配置不应改变已有设置")
    bad_input = [{}, dict(images=[]), dict(images="a"), dict(images=[None]),
                 dict(images=["data:image/png;base64,QQ=="]), dict(images=[image(40,(12,12))]),
                 dict(images=imgs[:2]), dict(seq, images=imgs[:1]), dict(seq, images=imgs+[image(120)]),
                 dict(seq, images=imgs[:3]+imgs[:1]), dict(seq, images=[imgs[0],image(220)]),
                 dict(seq, images=[imgs[0],image(92,(96,56))]),
                 dict(mode="sequence", images=imgs[:7])]
    bad_input.extend(dict(seq,interval=dt) for dt in (False, 0, 11, -1, "2", 1.5, None))
    for item in bad_input:
        api("analyze", item, 400)
    for key in (True, "1", None, -1, 0, 2**63, -(2**63)-1):
        api("review", dict(id=key, review="已查看"), 400)
    check(fixture.calls==0 and api("history")==[], "错误输入流入推理或入库")
    print(f"PASS 非法值与边界拒绝 {len(bad_cfg)+len(bad_input)+7} 项，均为 HTTP 400", flush=True)

    group = api("analyze", seq)
    check(group["span"]==120 and group["alerts"]==["dwell","parcel"], "25 张上限")
    fixture.carry = False
    ordinary = api("analyze", single)
    check(not ordinary["alerts"], "单图不计时")
    api("review", dict(id=ordinary["id"],review="已查看"), 400)
    fixture.carry = True
    api("clear",{})

    with ThreadPoolExecutor(max_workers=THREADS) as pool:
        routes = ("status","history","metrics","samples")
        def read(i):
            return api(routes[i % len(routes)])
        start = time.perf_counter()
        list(pool.map(read,range(1024)))
        print(f"PASS {THREADS} 线程读取 1024 次，耗时 {time.perf_counter()-start:.2f} 秒", flush=True)

        for action in ("off/on", "settings", "clear", "expire", "not-ready"):
            fixture.entered.clear()
            fixture.release.clear()
            before=fixture.calls
            waiting = pool.submit(api, "analyze", dict(seq,images=imgs[:7]), 409)
            try:
                check(fixture.entered.wait(20), "等待首帧超时")
                list(pool.map(lambda _:api("analyze", single,409),range(32)))
                if action=="off/on":
                    api("settings", {"enabled": False})
                    api("settings", {"enabled": True})
                elif action=="settings":
                    check(not api("settings", {"dwell":40})["enabled"], "改设置应关闭")
                elif action=="clear":
                    api("clear", {})
                elif action=="expire":
                    Clock.value = datetime(2027,1,1,2)
                else:
                    server.worker.ready=False
            finally:
                fixture.release.set()
            waiting.result(timeout=20)
            check(fixture.calls==before+1 and api("history")==[], ("过期结果被保留",action))
            server.worker.ready=True
            Clock.value = datetime(2027,1,1,23,10)
            api("settings", {"enabled": True})
        print("PASS 160 次并发占用拦截，5 种在途任务失效后均无结果入库",flush=True)
        records=[api("analyze",single)["id"] for _ in range(240)]
        check([r["id"] for r in api("history")] == records[-200:][::-1], "历史上限或排序错误")
        api("review",dict(id=records[0],review="已查看"),404)
        def review(i):
            state=("已查看","误提示","证据不足")[i%3]
            result=api("review",dict(id=records[i],review=state))
            check(result["review"]==state, "状态未写入")
            return result["id"],state
        changed=dict(pool.map(review, range(40,240)))
        check({r["id"]:r["review"] for r in api("history")}==changed,"并发复核与数据库不一致")
        check(not any("data:image" in json.dumps(r) for r in api("history")), "记录包含原图")
        print("PASS 写入 240 条，保留最新 200 条；并发复核 200 条后逐条核对成功",flush=True)

    api("clear",{})
    api("settings",{"enabled": False})
    check(not api("status")["enabled"] and api("history")==[], "关闭并清空")
    times.sort()
    print(f"PASS HTTP {len(times)} 次，状态码计数 {dict(sorted(counts.items()))}，"
          f"P95 {times[(95*len(times)-1)//100]:.1f} ms（含预期拒绝；不代表模型耗时）")


if __name__=="__main__":
    start=time.perf_counter()
    print(f"仅本机 · 推理替身 · 不加载视觉模型 · seed={SEED}",flush=True)
    rng=random.Random(SEED)
    check_intervals(rng)
    check_sequences(rng)
    scratch=ROOT.parent / "JA08_build"
    with tempfile.TemporaryDirectory(prefix="ja08-stress-",dir=scratch if scratch.is_dir() else None) as tmp:
        with isolated_server(Path(tmp)) as srv:
            check_http(*srv)
    print(f"PASS 临时库已释放，总耗时 {time.perf_counter()-start:.2f} 秒")
