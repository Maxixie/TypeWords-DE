# Schritte plus Neu 单词表源数据

- 现在网站上的两本单词本由 `scripts/build_a1_merged.py` 生成：Schritte 逐课词表 + `data/a1/extra_words.tsv`（Das Leben A1.1/A1.2、Goethe A1 Wortliste 中的新增词，释义自写），去重后分成 A1.1 / A1.2。
- `L01.tsv` … `L14.tsv`：按 *Schritte plus Neu* A1.1/A1.2 每课 Lernwortschatz 的词目整理（德语 \t 中文释义 \t 书中给出的动词形式）。中文释义由本项目自行编写。
- 不收录教材中的例句、对话和课文。短文练习使用 `data/original/` 里的原创内容。
- 名词复数来自 [gambolputty/german-nouns](https://github.com/gambolputty/german-nouns)（CC BY-SA 4.0，Wiktionary 数据）。

生成结果在 `public/dicts/de/word/spn-*.json` 与 `public/list/word.json`。
