"""把 data/original/extras/L*.txt 中原创的例句、搭配、相关词合并进单词词典。可重复运行。"""
import glob, json, os, re
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sent, phr, groups = {}, {}, []
for f in sorted(glob.glob(f'{root}/data/original/extras/L*.txt')):
    for ln, line in enumerate(open(f, encoding='utf-8'), 1):
        line = line.strip()
        if not line or line.startswith('#'):
            continue
        parts = [p.strip() for p in line.split(' | ')]
        if parts[0] == '@':
            groups.append((parts[1], [w.strip() for w in parts[2].split('/') if w.strip()]))
            continue
        if len(parts) != 4 or parts[1] not in ('s', 'p'):
            raise SystemExit(f'{f}:{ln} 格式错误: {line}')
        w, kind, de, zh = parts
        (sent if kind == 's' else phr).setdefault(w, []).append({'c': de, 'cn': zh})
known = set()
for f in glob.glob(f'{root}/public/dicts/de/word/spn-*.json'):
    data = json.load(open(f, encoding='utf-8'))
    for w in data:
        k = w['word']
        known.add(k)
        w['sentences'] = sent.get(k, [])
        w['phrases'] = [p for p in w.get('phrases', []) if not p.get('x')] + [dict(p, x=1) for p in phr.get(k, [])]
        w['synos'] = [{'pos': '', 'cn': label, 'ws': [o for o in ws if o != k]} for label, ws in groups if k in ws]
    json.dump(data, open(f, 'w', encoding='utf-8'), ensure_ascii=False)
missing = sorted({k for k in list(sent) + list(phr) if k not in known} | {w for _, ws in groups for w in ws if w not in known})
print('例句', sum(map(len, sent.values())), '搭配', sum(map(len, phr.values())), '分组', len(groups))
if missing:
    print('⚠️ 不在词表中的词：', missing)
