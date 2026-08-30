"""스와힐리어/한국어 음성 합성. 받아온 mp3 는 캐시에 남겨 두 번 부르지 않는다."""

import hashlib
import json
import os
import subprocess
import time
import urllib.parse
import urllib.request

ENDPOINT = "https://translate.googleapis.com/translate_tts"
ELEVEN_ENDPOINT = "https://api.elevenlabs.io/v1/text-to-speech"
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36"

# 손을 거의 대지 않는다. 앞선 판에서는 피치를 내리고 aecho 로 울림을 넣었는데,
# aecho 는 55ms/115ms 짜리 콤 필터라 목소리에 금속성이 붙고, 피치 다운(asetrate)
# 뒤에 다시 atempo 로 길이를 되돌리는 과정에서 워블이 생겼다. 둘 다 "기계적"으로
# 들리는 원인이라 걷어냈다. 남긴 것은 낭독 음성이 얇게 들리는 것만 메우는 정도다.
VOICE_SW = (
    "highpass=f=85,"                                        # 저역 웅웅거림
    "equalizer=f=220:width_type=q:w=0.8:g=2.0,"              # 목소리의 두께
    "equalizer=f=420:width_type=q:w=1.2:g=-1.5,"             # 먹먹함 정리
    "equalizer=f=3200:width_type=q:w=1.4:g=1.5,"             # 자음의 또렷함
    "acompressor=threshold=-20dB:ratio=2:attack=15:release=250:makeup=1.5"
)
# 한국어 뜻은 안내 음성이라 조금 물러나 있게만 한다.
VOICE_KO = "equalizer=f=220:width_type=q:w=1:g=1.5,acompressor=threshold=-20dB:ratio=2:makeup=1,volume=0.7"


def uses_eleven():
    return bool(os.environ.get("ELEVENLABS_API_KEY"))


def _fetch_eleven(text, path):
    """ELEVENLABS_API_KEY 가 있으면 이쪽을 쓴다. 목소리 결이 훨씬 살아 있다.

    voice_id 와 model_id 는 환경변수로 받는다 — 제공되는 목소리 목록과 모델 이름은
    수시로 바뀌고, 스와힐리어를 어느 모델이 제대로 읽는지도 그때그때 다르다.
    한 문장 먼저 뽑아서 발음을 확인하고 나머지를 돌리는 것이 안전하다.
    """
    voice = os.environ.get("ELEVENLABS_VOICE_ID")
    if not voice:
        raise RuntimeError(
            "ELEVENLABS_API_KEY 는 있는데 ELEVENLABS_VOICE_ID 가 없다. "
            "elevenlabs.io 에서 쓸 목소리의 voice id 를 골라 넣어라."
        )
    model = os.environ.get("ELEVENLABS_MODEL", "eleven_v3")
    body = json.dumps({
        "text": text,
        "model_id": model,
        # 낮은 stability = 억양의 진폭이 커진다. 낭독체보다 말하는 결에 가깝게.
        "voice_settings": {"stability": 0.35, "similarity_boost": 0.75, "style": 0.55},
    }).encode()
    req = urllib.request.Request(
        f"{ELEVEN_ENDPOINT}/{voice}",
        data=body,
        headers={
            "xi-api-key": os.environ["ELEVENLABS_API_KEY"],
            "Content-Type": "application/json",
            "Accept": "audio/mpeg",
        },
    )
    with urllib.request.urlopen(req, timeout=60) as resp:
        data = resp.read()
    with open(path, "wb") as fp:
        fp.write(data)


def _fetch(text, lang, speed, path):
    query = urllib.parse.urlencode(
        {"ie": "UTF-8", "q": text, "tl": lang, "client": "gtx", "ttsspeed": speed}
    )
    req = urllib.request.Request(f"{ENDPOINT}?{query}", headers={"User-Agent": UA})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                data = resp.read()
            if len(data) < 512:
                raise RuntimeError(f"응답이 너무 짧다({len(data)}B)")
            with open(path, "wb") as fp:
                fp.write(data)
            return
        except Exception as exc:  # 레이트 리밋이면 조금 쉬고 다시
            if attempt == 3:
                raise RuntimeError(f"TTS 실패: {text!r} ({exc})") from exc
            time.sleep(2 ** attempt)


def speak(text, lang, speed, cache_dir, warm=True, stretch=1.0):
    """text 를 합성하고 후처리한 wav 경로를 돌려준다.

    ttsspeed 는 단계가 거칠어서(보통 / 0.3 이하로 내리면 35%쯤 느려지는 것이 전부)
    더 느린 연습용 트랙은 stretch 로 마저 늘린다. atempo 는 음높이를 건드리지 않는다.
    """
    os.makedirs(cache_dir, exist_ok=True)
    backend = "eleven" if (lang == "sw" and os.environ.get("ELEVENLABS_API_KEY")) else "google"
    # 받아온 원본과 후처리 결과는 따로 캐시한다. 같은 문장을 속도만 달리해 두 번
    # 쓰기 때문에, 키를 하나로 묶으면 똑같은 음성을 두 번 받아온다.
    raw_key = hashlib.md5(f"{text}|{lang}|{speed}|{backend}".encode()).hexdigest()[:16]
    key = hashlib.md5(
        f"{text}|{lang}|{speed}|{warm}|{stretch}|{backend}|v2".encode()
    ).hexdigest()[:16]
    raw = os.path.join(cache_dir, f"{raw_key}.mp3")
    wav = os.path.join(cache_dir, f"{key}.wav")
    if os.path.exists(wav):
        return wav
    if not os.path.exists(raw):
        if lang == "sw" and os.environ.get("ELEVENLABS_API_KEY"):
            _fetch_eleven(text, raw)
        else:
            _fetch(text, lang, speed, raw)
            time.sleep(0.6)

    chain = VOICE_SW if warm else VOICE_KO
    if stretch != 1.0:
        # rubberband 는 늘리면서 포먼트를 지킨다. atempo 로 같은 만큼 늘리면
        # 모음이 번지면서 합성음 티가 난다.
        chain += (f",rubberband=tempo={stretch}:pitch=1:formant=preserved"
                  f":transients=smooth:detector=soft:pitchq=quality")
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", raw,
         "-af", chain, "-ar", "44100", "-ac", "1", wav],
        check=True,
    )
    return wav


def duration(path):
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration",
         "-of", "default=nw=1:nk=1", path],
        capture_output=True, text=True, check=True,
    )
    return float(out.stdout.strip())


def silence(seconds, cache_dir):
    os.makedirs(cache_dir, exist_ok=True)
    path = os.path.join(cache_dir, f"sil-{seconds:.2f}.wav")
    if not os.path.exists(path):
        subprocess.run(
            ["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi",
             "-i", "anullsrc=r=44100:cl=mono", "-t", f"{seconds:.3f}", path],
            check=True,
        )
    return path
