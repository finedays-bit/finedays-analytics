#!/usr/bin/env python3
"""회화 연습 영상 만들기.

한 문장을 다섯 걸음으로 지나간다: 뜻 → 듣기 → 천천히(강세) → 따라 말하기(빈 자리)
→ 다시 듣기. 따라 말하기 구간은 원어민이 말한 길이에 비례해서 잡는다. 고정 3초로
두면 짧은 문장에서는 지루하고 긴 문장에서는 못 따라간다.

    python3 make_video.py data/gospel-03-prayer.json -o out/기도와축복.mp4
"""

import argparse
import json
import os
import shutil
import subprocess
import sys

import slides
import tts

FPS = 30


def run(cmd):
    subprocess.run(cmd, check=True)


def concat_audio(parts, out_path, work):
    """wav 조각들을 이어 붙이고 전체 음량을 한 번에 맞춘다."""
    listing = os.path.join(work, "audio.txt")
    with open(listing, "w") as fp:
        for path in parts:
            fp.write(f"file '{os.path.abspath(path)}'\n")
    raw = os.path.join(work, "voice-raw.wav")
    run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0",
         "-i", listing, "-c", "copy", raw])
    run(["ffmpeg", "-y", "-loglevel", "error", "-i", raw,
         "-af", "loudnorm=I=-16:TP=-1.5:LRA=11", "-ar", "44100", "-ac", "2", out_path])
    return out_path


def build(data_path, out_path, pad_scale, keep_ko, cache):
    data = json.load(open(data_path, encoding="utf-8"))
    lines = data["lines"]
    work = os.path.join(cache, "work")
    frames_dir = os.path.join(work, "frames")
    shutil.rmtree(work, ignore_errors=True)
    os.makedirs(frames_dir, exist_ok=True)

    audio_parts, frames = [], []  # frames: (png, 초)

    def add(audio, png, seconds=None):
        audio_parts.append(audio)
        frames.append((png, seconds if seconds is not None else tts.duration(audio)))

    # 표지
    title_png = slides.render_title(data, os.path.join(frames_dir, "title.png"), len(lines))
    add(tts.silence(3.0, cache), title_png, 3.0)

    for idx, line in enumerate(lines, 1):
        print(f"  [{idx}/{len(lines)}] {line['no']} {line['sw']}", flush=True)
        # 기본 속도부터 이미 느리게 간다. 원어민 속도로 들려주면 초급자는 음절을
        # 구분하지 못하고, 강세가 어디 붙는지도 들리지 않는다.
        # 구글 음성은 ttsspeed 를 내리면 20%쯤 느려지고 나머지는 rubberband 로,
        # ElevenLabs 는 그 손잡이가 없어 전부 rubberband 로 늘린다.
        eleven = tts.uses_eleven()
        sw_base = tts.speak(line["sw"], "sw", 0.24, cache, stretch=0.72 if eleven else 0.85)
        sw_slow = tts.speak(line["sw"], "sw", 0.24, cache, stretch=0.60 if eleven else 0.72)
        spoken = tts.duration(sw_base)

        png = lambda step, tag="": slides.render(
            line, data, step, os.path.join(frames_dir, f"{line['no']}-{step}{tag}.png"))

        if keep_ko:
            ko = tts.speak(line["ko"], "ko", 1, cache, warm=False)
            add(ko, png(0))
            add(tts.silence(0.3, cache), png(0), 0.3)

        add(sw_base, png(1))
        add(tts.silence(0.35, cache), png(1), 0.35)
        add(sw_slow, png(2))
        add(tts.silence(0.3, cache), png(2), 0.3)

        # 따라 말하기 — 남은 시간 막대가 1초마다 줄어든다
        gap = round(spoken * pad_scale + 0.6, 2)
        step_count = max(1, int(round(gap)))
        chunk = gap / step_count
        for k in range(step_count):
            frame = slides.render(
                line, data, 3, os.path.join(frames_dir, f"{line['no']}-3-{k}.png"),
                remain=(k * chunk, gap))
            add(tts.silence(chunk, cache), frame, chunk)

        add(sw_base, png(4))
        add(tts.silence(0.7, cache), png(4), 0.7)

    outro = slides.render_outro(data, os.path.join(frames_dir, "outro.png"))
    add(tts.silence(3.0, cache), outro, 3.0)

    voice = concat_audio(audio_parts, os.path.join(work, "voice.wav"), work)

    listing = os.path.join(work, "frames.txt")
    with open(listing, "w") as fp:
        for path, seconds in frames:
            fp.write(f"file '{os.path.abspath(path)}'\nduration {seconds:.3f}\n")
        fp.write(f"file '{os.path.abspath(frames[-1][0])}'\n")  # concat 규칙상 마지막은 한 번 더

    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    run(["ffmpeg", "-y", "-loglevel", "error",
         "-f", "concat", "-safe", "0", "-i", listing, "-i", voice,
         "-c:v", "libx264", "-preset", "medium", "-crf", "20",
         "-pix_fmt", "yuv420p", "-r", str(FPS), "-vf", "format=yuv420p",
         "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", "-shortest",
         out_path])
    return out_path, sum(s for _, s in frames)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("data")
    ap.add_argument("-o", "--out", default="out/practice.mp4")
    ap.add_argument("--pad", type=float, default=1.2,
                    help="따라 말하기 구간 = 원어민 발화 길이 x 이 값 + 0.6초")
    ap.add_argument("--no-korean", action="store_true", help="한국어 뜻 음성을 넣지 않는다")
    ap.add_argument("--cache", default=".cache")
    args = ap.parse_args()

    for tool in ("ffmpeg", "ffprobe"):
        if not shutil.which(tool):
            sys.exit(f"{tool} 가 없다. apt-get install -y ffmpeg")

    print(f"만드는 중: {args.data}")
    path, seconds = build(args.data, args.out, args.pad, not args.no_korean, args.cache)
    size = os.path.getsize(path) / 1e6
    print(f"완료: {path}  ({int(seconds // 60)}분 {int(seconds % 60)}초, {size:.1f}MB)")


if __name__ == "__main__":
    main()
