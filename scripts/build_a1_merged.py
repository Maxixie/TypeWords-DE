#!/usr/bin/env python3
"""
合并 A1 词表：Schritte plus Neu（逐课词表）+ Das Leben A1.1/A1.2 词表 + Goethe A1 Wortliste，去重后生成
A1.1 / A1.2 两本单词本（public/dicts/de/word/spn-a11.json、spn-a12.json）。

- Schritte 部分直接读取逐课词典 spn-a11-lN.json / spn-a12-lN.json（含复数、原创例句等）。
- 其他教材新增的词在 data/a1/extra_words.tsv：级别 \t 词条 \t 词性 \t 中文释义（本项目自写）\t 变化形式。
  只收词条和语法形式，不收录任何教材里的例句或释义。
- 去重规则：去掉 sich / 标点后小写比较（保留冠词，所以 essen 和 das Essen 算两个词）；
  A1.1 出现过的词不再放进 A1.2。
"""
import json, os, re, csv

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WD = os.path.join(ROOT, 'public/dicts/de/word')
OUT_TSV = os.path.join(ROOT, 'data/a1')


def key(w: str) -> str:
    w = re.sub(r'^\(sich\)\s*|^sich\s+', '', w.strip())
    w = re.sub(r'[!.?,…]+$', '', w).strip()
    w = w.replace('(e)', 'e') if w.endswith('(e)') else w
    return re.sub(r'\s+', ' ', w).lower()


def forms_phrase(word, pos, forms):
    if not forms:
        return []
    if forms == '(Sg.)':
        return [{'c': 'kein Plural', 'cn': '通常不用复数'}]
    if forms == '(Pl.)':
        return [{'c': 'nur Plural', 'cn': '只有复数'}]
    if pos == 'n.':
        return [{'c': forms, 'cn': '复数'}]
    if pos == 'v.':
        return [{'c': forms, 'cn': '变位 / 完成时'}]
    return [{'c': forms, 'cn': '其他形式'}]


def load_lessons(level, lessons):
    words = []
    for n in lessons:
        for w in json.load(open(os.path.join(WD, f'spn-a1{level}-l{n}.json'), encoding='utf-8')):
            w = dict(w)
            w['_src'] = f'Schritte L{n:02d}'
            words.append(w)
    return words


def main():
    extra = [r for r in csv.reader(open(os.path.join(OUT_TSV, 'extra_words.tsv'), encoding='utf-8'), delimiter='\t') if r and r[0].strip()]
    books = {'1': load_lessons(1, range(1, 8)), '2': load_lessons(2, range(8, 15))}
    seen = set()
    result = {'1': [], '2': []}
    for lvl in ('1', '2'):
        for w in books[lvl]:
            k = key(w['word'])
            if k in seen:
                continue
            seen.add(k)
            result[lvl].append(w)
        for row in extra:
            lv, word, pos, cn, forms = (row + [''] * 5)[:5]
            if lv != lvl:
                continue
            k = key(word)
            if k in seen:
                continue
            seen.add(k)
            result[lvl].append({
                'word': word, 'phonetic0': '', 'phonetic1': '',
                'trans': [{'pos': pos if pos in ('n.', 'v.', 'adj.', 'adv.') else '', 'cn': cn}],
                'sentences': [], 'phrases': forms_phrase(word, pos, forms), 'synos': [],
                'relWords': {'root': '', 'rels': []}, 'etymology': [],
                '_src': 'Das Leben / Goethe A1',
            })
    for lvl, words in result.items():
        did = f'spn-a1{lvl}'
        out, tsv = [], []
        for i, w in enumerate(words):
            src = w.pop('_src')
            w['id'] = f'{did}-{i + 1}'
            out.append(w)
            forms = '; '.join(p['c'] for p in w.get('phrases', []) if not p.get('x') and p['cn'] in ('复数', '变位 / 完成时', '通常不用复数', '只有复数', '其他形式'))
            tsv.append([w['word'], w['trans'][0]['pos'] if w['trans'] else '', '；'.join(t['cn'] for t in w['trans']), forms, src])
        json.dump(out, open(os.path.join(WD, f'{did}.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        with open(os.path.join(OUT_TSV, f'A1.{lvl}.tsv'), 'w', encoding='utf-8') as f:
            f.write('word\tpos\tcn\tforms\tsource\n')
            for r in tsv:
                f.write('\t'.join(r) + '\n')
        print(did, len(out), '其中新增', sum(1 for r in tsv if r[4].startswith('Das')))


if __name__ == '__main__':
    main()
