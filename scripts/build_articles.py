"""Build original German article books from data/original/articles.txt."""
import json, os, re
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = open(f'{root}/data/original/articles.txt', encoding='utf-8').read()
arts = []
for block in re.split(r'^### ', src, flags=re.M)[1:]:
    head, *body = block.rstrip().split('\n')
    num, title = head.split(' · ', 1)
    m = re.fullmatch(r'(\d+)([a-z]?)', num.strip())
    lesson, sub = int(m.group(1)), m.group(2)
    de_t, zh_t = [s.strip() for s in title.split('|')]
    paras_de, paras_zh, cur_de, cur_zh = [], [], [], []
    for line in body + ['']:
        if not line.strip():
            if cur_de:
                paras_de.append('\n'.join(cur_de)); paras_zh.append('\n'.join(cur_zh))
            cur_de, cur_zh = [], []
            continue
        de, zh = [s.strip() for s in line.split('|')]
        cur_de.append(de); cur_zh.append(zh)
    arts.append((lesson, sub, de_t, zh_t, '\n\n'.join(paras_de), '\n\n'.join(paras_zh)))
# 每课第一篇保持原来的 id（10000+课号），同课新增的 b/c/d 篇用 11000+课号*10+序号
arts.sort(key=lambda a: (a[0], a[1]))
now = '2026-12-06 00:00:00'
os.makedirs(f'{root}/public/dicts/de/article', exist_ok=True)
lst = []
for book, rng in (('A1.1', range(1, 8)), ('A1.2', range(8, 15))):
    bid = 'de-text-' + book.lower().replace('.', '')
    items = [{'id': 10000 + n if not sub else 11000 + n * 10 + (ord(sub) - 96), 'title': f'Lektion {n}: {t}' if not sub else f'Lektion {n}{sub.upper()}: {t}',
              'titleTranslate': z, 'text': d, 'textTranslate': c,
              'audioSrc': '', 'lrcPosition': [], 'question': None, 'nameList': None, 'quote': None, 'userId': None}
             for n, sub, t, z, d, c in arts if n in rng]
    fn = f'{bid}.json'
    json.dump(items, open(f'{root}/public/dicts/de/article/{fn}', 'w', encoding='utf-8'), ensure_ascii=False)
    lst.append({'id': bid, 'enName': bid, 'name': f'德语短文 {book}',
                'description': f'原创德语短文（中德对照），配合 Schritte plus Neu {book} 第 {rng[0]}–{rng[-1]} 课的主题和词汇，包含叙述、对话、表格、邮件、告示等文体，共 {len(items)} 篇',
                'categoryId': 4, 'url': fn, 'length': len(items), 'language': 'de', 'translateLanguage': 'zh_CN', 'version': 1,
                'type': 'article', 'isDefault': False, 'recommended': True, 'userId': '', 'createdAt': now, 'updatedAt': now,
                'cover': None, 'hidden': False, 'category': '文章学习', 'tags': [book]})
for f in ('article.json', 'recommend_article.json'):
    json.dump(lst, open(f'{root}/public/list/{f}', 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
print([(e['id'], e['length']) for e in lst])
