"""연습 화면 렌더링. 원본 인쇄물의 배치를 그대로 화면 비율로 옮긴 것."""

import os

from PIL import Image, ImageDraw, ImageFont

import swahili

W, H = 1920, 1080
CJK_B = "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"
CJK_R = "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"

THEMES = {
    "blue": {"bg": "#f7f9fd", "band": "#e9f0fb", "rule": "#3a6fb7", "accent": "#2f5d9e",
             "read": "#4a7fc1", "ink": "#1b1d21", "sub": "#8b939f", "card": "#ffffff"},
    "warm": {"bg": "#fbf8f3", "band": "#f6efe3", "rule": "#c2703a", "accent": "#b7692f",
             "read": "#c2703a", "ink": "#1b1d21", "sub": "#8b939f", "card": "#ffffff"},
}

STEPS = [("뜻", "뜻 보기"), ("듣기", "듣기"), ("천천히", "천천히 · 강세"),
         ("따라", "따라 말하기"), ("확인", "다시 듣기")]

_fonts = {}


def font(path, size):
    key = (path, size)
    if key not in _fonts:
        # ttc 안에서 한국어 자형을 쓰는 얼굴을 고른다(index 1 = KR)
        _fonts[key] = ImageFont.truetype(path, size, index=1 if path.endswith(".ttc") else 0)
    return _fonts[key]


def _w(draw, text, f):
    return draw.textlength(text, font=f)


def _fit(draw, text, path, start, limit):
    """가로 폭 limit 안에 들어오는 가장 큰 글자 크기를 찾는다."""
    size = start
    while size > 20 and _w(draw, text, font(path, size)) > limit:
        size -= 2
    return font(path, size)


def _rounded(draw, box, radius, fill=None, outline=None, width=1):
    draw.rounded_rectangle(box, radius=radius, fill=fill, outline=outline, width=width)


def render(line, meta, step, out_path, remain=None):
    """한 문장의 화면 한 장. step 은 STEPS 의 인덱스, remain 은 따라 말하기 남은 초."""
    t = THEMES.get(meta.get("theme", "blue"), THEMES["blue"])
    img = Image.new("RGB", (W, H), t["bg"])
    d = ImageDraw.Draw(img)

    # 머리말 띠
    d.rectangle([0, 0, W, 168], fill=t["band"])
    d.rectangle([0, 166, W, 172], fill=t["rule"])
    d.text((96, 40), meta["series"], font=font(CJK_R, 30), fill=t["accent"])
    d.text((96, 82), meta["title"], font=font(CJK_B, 58), fill=t["ink"])
    tw = _w(d, meta["title"], font(CJK_B, 58))
    d.text((96 + tw + 26, 106), meta["subtitle"], font=font(CJK_R, 30), fill=t["sub"])
    page = meta["page"]
    d.text((W - 96 - _w(d, page, font(CJK_B, 46)), 76), page, font=font(CJK_B, 46), fill=t["sub"])

    # 본문 카드
    _rounded(d, [96, 244, W - 96, 786], 28, fill=t["card"], outline="#e3e8f0", width=2)
    d.text((150, 292), line["no"], font=font(CJK_B, 44), fill=t["sub"])

    # 한글 발음
    d.text((150, 372), line["ko_read"], font=_fit(d, line["ko_read"], CJK_R, 54, W - 400),
           fill=t["read"])

    # 스와힐리어 + 강세 밑줄
    sw = line["sw"]
    f_sw = _fit(d, sw, CJK_B, 104, W - 340)
    x0, y0 = 150, 448
    d.text((x0, y0), sw, font=f_sw, fill=t["ink"])
    top = y0 + f_sw.size + 14
    for a, b in swahili.stress_spans(sw):
        xa = x0 + _w(d, sw[:a], f_sw)
        xb = x0 + _w(d, sw[:b], f_sw)
        d.rounded_rectangle([xa, top, xb, top + 8], radius=4, fill=t["rule"])

    # 한국어 뜻 — 아직 안 나온 단계에서는 흐리게
    ko_color = t["ink"] if step >= 0 else t["sub"]
    d.text((150, 660), line["ko"], font=_fit(d, line["ko"], CJK_R, 52, W - 400), fill=ko_color)

    # 단계 표시
    bx, by, bw, bh, gap = 96, 880, 330, 92, 24
    for i, (_, label) in enumerate(STEPS):
        x = bx + i * (bw + gap)
        on = i == step
        _rounded(d, [x, by, x + bw, by + bh], 18,
                 fill=t["rule"] if on else "#eef1f6",
                 outline=t["rule"] if on else "#e3e8f0", width=2)
        f = font(CJK_B, 38) if on else font(CJK_R, 34)
        d.text((x + (bw - _w(d, label, f)) / 2, by + (bh - f.size) / 2 - 4), label,
               font=f, fill="#ffffff" if on else t["sub"])

    # 따라 말하기 구간의 남은 시간 막대
    if remain is not None and remain[1] > 0:
        done, total = remain
        x = bx + 3 * (bw + gap)
        d.rounded_rectangle([x + 20, by + bh - 16, x + bw - 20, by + bh - 10], radius=3,
                            fill="#ffffff40")
        span = (bw - 40) * max(0.0, 1 - done / total)
        if span > 2:
            d.rounded_rectangle([x + 20, by + bh - 16, x + 20 + span, by + bh - 10],
                                radius=3, fill="#ffffff")

    d.text((96, 1012), "윗줄 = 한글 발음  ·  밑줄 = 강세(끝에서 두 번째 음절)  ·  아랫줄 = 스와힐리어",
           font=font(CJK_R, 28), fill=t["sub"])
    img.save(out_path)
    return out_path


def render_title(meta, out_path, lines_count):
    t = THEMES.get(meta.get("theme", "blue"), THEMES["blue"])
    img = Image.new("RGB", (W, H), t["band"])
    d = ImageDraw.Draw(img)
    d.text((160, 300), meta["series"], font=font(CJK_R, 40), fill=t["accent"])
    d.text((160, 370), meta["title"], font=font(CJK_B, 130), fill=t["ink"])
    d.text((160, 530), meta["subtitle"], font=font(CJK_R, 56), fill=t["sub"])
    d.rounded_rectangle([160, 630, 460, 638], radius=4, fill=t["rule"])
    d.text((160, 690), f"{lines_count}문장  ·  뜻 → 듣기 → 천천히 → 따라 말하기 → 다시 듣기",
           font=font(CJK_R, 44), fill=t["ink"])
    d.text((160, 770), "강세는 거의 언제나 끝에서 두 번째 음절입니다.",
           font=font(CJK_R, 40), fill=t["sub"])
    d.text((160, 830), "밑줄 친 부분을 조금 길고 세게 소리 내세요.",
           font=font(CJK_R, 40), fill=t["sub"])
    img.save(out_path)
    return out_path


def render_outro(meta, out_path):
    t = THEMES.get(meta.get("theme", "blue"), THEMES["blue"])
    img = Image.new("RGB", (W, H), t["band"])
    d = ImageDraw.Draw(img)
    msg = "Mungu akubariki."
    f = font(CJK_B, 120)
    d.text(((W - _w(d, msg, f)) / 2, 420), msg, font=f, fill=t["ink"])
    sub = "하나님이 당신을 축복하시길."
    f2 = font(CJK_R, 52)
    d.text(((W - _w(d, sub, f2)) / 2, 580), sub, font=f2, fill=t["sub"])
    img.save(out_path)
    return out_path
