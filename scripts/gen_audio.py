#!/usr/bin/env python3
"""
生成德语 AI 语音文件（Piper TTS，声音：de_DE-thorsten-high，开源）。

在能访问 huggingface.co 的电脑上运行（例如自己的 Mac）：
    python3 -m venv .venv-audio && . .venv-audio/bin/activate
    pip install piper-tts lameenc
    python3 scripts/gen_audio.py            # 增量生成，已存在的文件会跳过

输出：
    public/sound/de/tts/<hash>.mp3   每段文本一个文件
    public/sound/de/tts/index.json   所有已生成文本的 hash 列表（网页据此决定是否用 AI 语音）
hash 规则与 app/core/hooks/sound.ts 中 ttsTextHash 一致。
"""
import io, json, os, re, sys, urllib.request, wave, glob

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'sound', 'de', 'tts')
MODEL_DIR = os.path.join(ROOT, '.piper')
VOICE = os.environ.get('PIPER_VOICE', 'de_DE-thorsten-high')
HF = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/de/de_DE/thorsten/high/'


def norm(t: str) -> str:
    return re.sub(r'\s+', ' ', t).strip()


def fnv(t: str) -> str:
    h = 0x811C9DC5
    for b in norm(t).encode('utf-8'):
        h ^= b
        h = (h * 0x01000193) & 0xFFFFFFFF
    return f'{h:08x}'


def collect_texts():
    texts = []
    for f in sorted(glob.glob(os.path.join(ROOT, 'public', 'dicts', 'de', 'word', '*.json'))):
        for w in json.load(open(f, encoding='utf-8')):
            texts.append(w['word'])
            for s in w.get('sentences') or []:
                texts.append(s['c'])
            for p in w.get('phrases') or []:
                c = p.get('c', '')
                # 只给真正的德语短语生成（跳过 “die Pl” 这类说明）
                if c and not c.startswith(('kein Plural', 'nur Plural')):
                    texts.append(c)
    for f in sorted(glob.glob(os.path.join(ROOT, 'public', 'dicts', 'de', 'article', '*.json'))):
        for a in json.load(open(f, encoding='utf-8')):
            texts.append(a['title'].split(': ', 1)[-1])
            for line in a['text'].split('\n'):
                line = line.strip()
                if not line:
                    continue
                texts.append(line)
                # 也按句号/问号/感叹号再切一次，防止网页断句与源文件不同
                for part in re.split(r'(?<=[.!?])\s+', line):
                    texts.append(part)
    # 语法模块的例句和练习答案
    for f in sorted(glob.glob(os.path.join(ROOT, 'public', 'grammar', '*.json'))):
        for u in json.load(open(f, encoding='utf-8'))['units']:
            for t in u['topics']:
                for e in t['examples']:
                    texts.append(e['de'])
                for e in t['exercises']:
                    texts.append(e['de'])
    seen, out = set(), []
    for t in texts:
        t = norm(t)
        if t and t not in seen:
            seen.add(t)
            out.append(t)
    return out


def ensure_model():
    os.makedirs(MODEL_DIR, exist_ok=True)
    onnx = os.path.join(MODEL_DIR, VOICE + '.onnx')
    for name in (VOICE + '.onnx', VOICE + '.onnx.json'):
        path = os.path.join(MODEL_DIR, name)
        if not os.path.exists(path):
            print('下载模型', name)
            urllib.request.urlretrieve(HF + name, path)
    return onnx


def main():
    from piper import PiperVoice  # pip install piper-tts
    import lameenc  # pip install lameenc

    os.makedirs(OUT, exist_ok=True)
    voice = PiperVoice.load(ensure_model())
    texts = collect_texts()
    print('共', len(texts), '段文本')
    done = []
    for i, t in enumerate(texts):
        h = fnv(t)
        mp3 = os.path.join(OUT, h + '.mp3')
        if not os.path.exists(mp3):
            buf = io.BytesIO()
            with wave.open(buf, 'wb') as wf:
                voice.synthesize_wav(t, wf) if hasattr(voice, 'synthesize_wav') else voice.synthesize(t, wf)
            buf.seek(0)
            with wave.open(buf, 'rb') as rf:
                rate, ch, pcm = rf.getframerate(), rf.getnchannels(), rf.readframes(rf.getnframes())
            enc = lameenc.Encoder()
            enc.set_bit_rate(48)
            enc.set_in_sample_rate(rate)
            enc.set_channels(ch)
            enc.set_quality(2)
            data = enc.encode(pcm) + enc.flush()
            open(mp3, 'wb').write(data)
        done.append(h)
        if i % 50 == 0:
            print(f'{i}/{len(texts)} {t[:40]}')
    existing = {os.path.basename(p)[:-4] for p in glob.glob(os.path.join(OUT, '*.mp3'))}
    json.dump(sorted(existing), open(os.path.join(OUT, 'index.json'), 'w'))
    print('完成，共', len(existing), '个音频文件')


if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] == '--list':
        for t in collect_texts():
            print(fnv(t), t)
    else:
        main()
