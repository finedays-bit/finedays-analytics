# 스와힐리어 회화 연습 영상 만들기

인쇄물 한 장을 그대로 따라 말하는 영상으로 바꾼다. 한 문장이 다섯 걸음을 지나간다.

    뜻 보기 → 듣기 → 천천히·강세 → 따라 말하기(빈 자리) → 다시 듣기

## 쓰는 법

```bash
apt-get install -y ffmpeg fonts-noto-cjk     # 한 번만
pip3 install pillow

python3 make_video.py data/gospel-03-prayer.json -o "out/기도와-축복-연습.mp4"
```

| 옵션 | 뜻 |
| --- | --- |
| `--pad 1.5` | 따라 말하기 구간 = 원어민 발화 길이 × 1.5 + 0.6초. 느리면 2.0 |
| `--no-korean` | 한국어 뜻 음성을 빼고 스와힐리어만 (복습용, 길이가 40%쯤 줄어든다) |
| `--cache .cache` | 받아온 음성을 남겨 둔다. 지우지 않으면 다시 만들 때 음성 요청이 없다 |

새 페이지는 `data/` 에 json 한 장을 더 놓으면 된다. 형식은 기존 파일과 같다.

## 강세는 손으로 적지 않는다

`swahili.py` 가 단어를 음절로 쪼개고 **끝에서 두 번째 음절**에 밑줄을 긋는다.
인쇄물에 적힌 규칙 그대로다. 100문장을 손으로 표시하면 몇 개는 반드시 틀리고,
틀린 강세는 그대로 외워진다.

음절 규칙에서 신경 쓴 것 두 가지 —

- 연속 모음은 각각이 한 음절이다: `Tuombe` → `Tu-o-mbe`, `Ninaomba` → `Ni-na-o-mba`
- `m`/`n` 뒤에 자음이 오면 선비음화(`mb`, `nd`, `ng`, `nj`, `nz`, `mw`, `ny`)일 때만
  한 소리로 붙고, 그 밖에는 `m` 자체가 한 음절이다:
  `mgonjwa` → `m-go-njwa`, `Mtakatifu` → `M-ta-ka-ti-fu`, `mbinguni` → `mbi-ngu-ni`

`python3 swahili.py` 로 분해 결과를 눈으로 확인할 수 있다.

## 목소리

기본은 구글 번역 TTS 의 스와힐리어(`sw`) 여성 음성이다. 동아프리카 원어민 발음이지만
낭독체라 감정이 크지 않다. 그래서 `tts.py` 에서 후처리를 건다 —
피치 7% 다운(굵기), 170Hz 부스트(가슴 울림), 350Hz 컷(웅웅거림 정리),
2.8kHz 부스트(또렷함), 짧은 룸 리버브, 컴프레서.

**더 살아 있는 목소리로 뽑으려면** ElevenLabs 키를 넣고 다시 돌리면 된다.
키가 있으면 스와힐리어 음성만 그쪽으로 가고, 피치 후처리는 자동으로 꺼진다.

```bash
export ELEVENLABS_API_KEY=...
export ELEVENLABS_VOICE_ID=...        # 쓰고 싶은 목소리의 voice id
export ELEVENLABS_MODEL=eleven_v3     # 기본값
rm -rf .cache                          # 구글 음성 캐시를 비우고
python3 make_video.py data/gospel-03-prayer.json -o "out/기도와-축복-연습.mp4"
```

모델별로 스와힐리어를 제대로 읽는지가 다르다. 16문장을 다 돌리기 전에 한 문장만
뽑아서 발음을 먼저 확인하는 편이 낫다.

## 만들어지는 것

1920×1080, 30fps, H.264 + AAC. 16문장 기준 약 3분 / 4.5MB.
`out/` 과 `.cache/` 는 커밋하지 않는다.
