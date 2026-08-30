"""스와힐리어 음절 분해와 강세 위치 계산.

강세 규칙은 자료 페이지에 적힌 것 그대로다 — "거의 언제나 끝에서 두 번째 음절".
음절은 직접 손으로 적지 않고 여기서 계산한다. 손으로 적으면 100문장에서 한두 개는
반드시 틀리고, 틀린 강세는 그대로 외워진다.
"""

VOWELS = "aeiouAEIOU"

# 비음 + 자음이 한 음절의 첫소리로 붙는 조합(선비음화). 그 밖의 m/n + 자음은
# m 자체가 한 음절이 된다: mgonjwa → m-go-njwa, Mtakatifu → M-ta-ka-ti-fu.
PRENASAL = {
    "m": set("bvwp"),
    "n": set("dgjzy"),
}

# 두 글자가 자음 하나로 소리나는 것들. 긴 것부터 본다.
DIGRAPHS = ["ng'", "ch", "sh", "th", "dh", "gh", "kh", "ny", "ng"]


def syllables(word):
    """단어를 음절 목록으로 나눈다. 모음 하나가 음절 하나(연속 모음은 각각 나뉜다)."""
    letters = [c for c in word if c.isalpha() or c == "'"]
    if not letters:
        return []
    w = "".join(letters)
    out, onset, i = [], "", 0

    while i < len(w):
        ch = w[i]
        if ch in VOWELS:
            out.append(onset + ch)
            onset = ""
            i += 1
            continue

        low = w[i:].lower()

        # 선비음화가 아닌 m/n 은 그 자체로 한 음절
        if ch.lower() in PRENASAL and i + 1 < len(w):
            nxt = w[i + 1].lower()
            if nxt not in VOWELS and nxt not in PRENASAL[ch.lower()] and not low.startswith("ng'"):
                if onset:
                    out.append(onset)
                out.append(ch)
                onset = ""
                i += 1
                continue

        for d in DIGRAPHS:
            if low.startswith(d):
                onset += w[i:i + len(d)]
                i += len(d)
                break
        else:
            onset += ch
            i += 1

    if onset:  # 모음으로 끝나지 않는 꼬리(외래어 등)는 앞 음절에 붙인다
        if out:
            out[-1] += onset
        else:
            out.append(onset)
    return out


def stress_span(word):
    """단어 안에서 강세 음절이 차지하는 (시작, 끝) 글자 위치. 1음절이면 None."""
    syls = syllables(word)
    if len(syls) < 2:
        return None
    target = syls[-2]

    # 음절 문자열을 원래 단어 위치로 되돌린다(구두점을 건너뛰며 센다)
    idx = [i for i, c in enumerate(word) if c.isalpha() or c == "'"]
    before = sum(len(s) for s in syls[:-2])
    if before + len(target) > len(idx):
        return None
    return idx[before], idx[before + len(target) - 1] + 1


def stress_spans(sentence):
    """문장 전체에 대해 강세 구간 목록 [(시작, 끝), ...] 을 돌려준다."""
    spans, pos = [], 0
    for token in sentence.split(" "):
        if token:
            span = stress_span(token)
            if span:
                spans.append((pos + span[0], pos + span[1]))
        pos += len(token) + 1
    return spans


if __name__ == "__main__":
    for w in ["Tuombe", "pamoja", "mbinguni", "mgonjwa", "Mtakatifu", "kukuombea",
              "Ninaomba", "familia", "kwa", "hii", "dhambi", "akubariki"]:
        print(f"{w:14s} {'-'.join(syllables(w)):26s} 강세={syllables(w)[-2] if len(syllables(w))>1 else '(없음)'}")
