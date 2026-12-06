#!/usr/bin/env python3
"""把 data/original/grammar/a1.txt（原创语法内容）转成 public/grammar/a1.json。"""
import json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'data/original/grammar/a1.txt')
OUT = os.path.join(ROOT, 'public/grammar/a1.json')
ORDER = {'conj': 0, 'copy': 1, 'fill': 2, 'order': 3, 'trans': 4}


def split(s):
    return [x.strip() for x in re.split(r'(?<!\|)\|(?!\|)', s)]


def alts(s):
    return [x.strip() for x in s.split('||') if x.strip()]


def parse():
    units, unit, topic, table = [], None, None, None
    errors = []
    for n, raw in enumerate(open(SRC, encoding='utf-8'), 1):
        line = raw.rstrip('\n')
        if not line.strip() or line.startswith('# '):
            if line.strip() == '':
                table = None
            continue
        if line.startswith('### '):
            num, title = split(line[4:])
            unit = {'lesson': int(num), 'articleId': 10000 + int(num), 'articleTitle': title, 'topics': []}
            units.append(unit); topic = None; table = None
            continue
        if line.startswith('== '):
            tid, title, sub = split(line[3:])
            topic = {'id': tid, 'title': title, 'subtitle': sub, 'lesson': unit['lesson'],
                     'blocks': [], 'examples': [], 'exercises': []}
            unit['topics'].append(topic); table = None
            continue
        tag, rest = line[0], line[2:].strip()
        if tag != 'T':
            table = None
        if tag == '?':
            topic['blocks'].append({'t': 'p', 'text': rest})
        elif tag == '!':
            topic['blocks'].append({'t': 'tip', 'text': rest})
        elif tag == 'T':
            cells = [c.strip() for c in line[2:].split('|')]
            if table is None:
                table = {'t': 'table', 'rows': []}
                topic['blocks'].append(table)
            table['rows'].append(cells)
        elif tag == 'E':
            de, cn = split(rest)
            topic['examples'].append({'de': de, 'cn': cn})
        elif tag == 'C':
            de, cn = split(rest)
            topic['exercises'].append({'type': 'copy', 'de': de, 'cn': cn})
        elif tag == 'F':
            parts = split(rest)
            sent, cn, hint = parts[0], parts[1], parts[2] if len(parts) > 2 else ''
            segs = []
            for i, piece in enumerate(re.split(r'\[([^\]]+)\]', sent)):
                if piece == '':
                    continue
                segs.append({'a': piece} if i % 2 else {'s': piece})
            if not any('a' in s for s in segs):
                errors.append(f'{n}: 填空没有 [答案]')
            topic['exercises'].append({'type': 'fill', 'segs': segs, 'de': re.sub(r'[\[\]]', '', sent), 'cn': cn, 'hint': hint})
        elif tag == 'O':
            chunks, ans, cn = split(rest)
            answers = alts(ans)
            topic['exercises'].append({'type': 'order', 'chunks': [c.strip() for c in chunks.split('/')], 'answers': answers, 'de': answers[0], 'cn': cn})
        elif tag == 'K':
            verb, cn, forms = split(rest)
            rows = []
            for part in forms.split(';'):
                pron, ans = part.split('=')
                rows.append({'p': pron.strip(), 'a': ans.strip()})
            de = ', '.join(f"{r['p'].split('/')[0]} {r['a']}" for r in rows)
            topic['exercises'].append({'type': 'conj', 'verb': verb, 'cn': cn, 'rows': rows, 'de': de})
        elif tag == 'R':
            cn, ans = split(rest)
            answers = alts(ans)
            topic['exercises'].append({'type': 'trans', 'cn': cn, 'answers': answers, 'de': answers[0]})
        else:
            errors.append(f'{n}: 无法识别的行 {line[:30]}')
    for u in units:
        for t in u['topics']:
            t['exercises'].sort(key=lambda e: ORDER[e['type']])
            for i, e in enumerate(t['exercises']):
                e['id'] = f"{t['id']}-{i + 1}"
    return units, errors


if __name__ == '__main__':
    units, errors = parse()
    if errors:
        print('\n'.join(errors)); sys.exit(1)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump({'level': 'A1', 'name': 'A1 语法', 'units': units}, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    nt = sum(len(u['topics']) for u in units); ne = sum(len(t['exercises']) for u in units for t in u['topics'])
    print(f'课 {len(units)} 语法点 {nt} 练习 {ne}')
