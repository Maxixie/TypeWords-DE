# TypeWords DE

用打字的方式学德语单词和短文，是一个开源的德语练习工具。

本项目是 [zyronon/TypeWords](https://github.com/zyronon/TypeWords) 的德语改编版，功能和结构跟随上游，把英语学习资源换成了德语资源。上游项目以 GPL-3.0 协议发布，本项目同样以 **GPL-3.0** 发布，并保留上游的版权声明。

在线访问：<https://maxixie.github.io/TypeWords-DE>

## 针对德语的改动

- **变音字母宽松输入**：没有德语键盘时，可以用 `a / o / u / s` 代替 `ä / ö / ü / ß`（可在设置里关闭）。也支持德语键盘和死键（dead key）输入。
- **德语发音**：使用浏览器自带的德语 TTS，可以选德国、奥地利或瑞士口音。
- **分词与查词**：分词支持德语字母，查词时会去掉冠词和 *sich*。查词和翻译链接改为 LEO（德汉）、DWDS（德德）和 DeepL。
- 移除了上游的统计脚本、小程序和打赏入口。

## 学习内容与版权说明

| 内容 | 来源 | 说明 |
| --- | --- | --- |
| 单词表（按课次） | 按 *Schritte plus Neu* A1.1 / A1.2（Hueber Verlag）每课 Lernwortschatz 的词目和顺序整理 | 只收录词目本身（带冠词、复数和书中给出的动词形式），**中文释义由本项目自行编写**，不包含教材中的例句和课文 |
| 名词复数 | [gambolputty/german-nouns](https://github.com/gambolputty/german-nouns) | CC BY-SA 4.0（数据来自 Wiktionary） |
| 文章（短文） | **本项目原创** | 按每课的主题和词汇自行编写的短文，附中文翻译，**不是教材课文** |

*Schritte plus Neu* 是 Hueber Verlag 的注册商标，本项目与 Hueber Verlag 没有任何关联。如果你在用这套教材，建议配合正版教材学习。

## 语法模块（A1）

德语版新增，原版没有。导航栏「语法」进入，按 Schritte plus Neu A1 第 1–14 课分成 30 个语法点，每课文章学完后会提示跳转到本课语法。每个语法点先看规则卡（中文讲解，关键术语附德语），再做打字练习：变位表 → 填空 → 连词成句 → 中译德，大小写和变音严格判定，做错的题按遗忘曲线进入错题复习。

规则说明、表格、例句和练习全部原创（`data/original/grammar/a1.txt` → `scripts/build_grammar.py` → `public/grammar/a1.json`）。参考书只用来确定语法点的范围和顺序，不摘抄书中内容。

## 课本 PDF 转 Markdown

`tools/pdf2md/` 里有一个调用开源项目 [Docling](https://github.com/docling-project/docling)（MIT 许可）的转换脚本，可以把课本 PDF 转成 Markdown，方便整理词表。转换结果保存在 `data/private/`，这个目录已被 `.gitignore` 忽略，只能留在本地或私有仓库，不要公开。用法见 [tools/pdf2md/README.md](tools/pdf2md/README.md)。

## 本地开发

```bash
pnpm install
pnpm dev            # 开发服务器
pnpm generate       # 生成静态站点到 .output/public
```

数据生成脚本：

- `data/schritte/L01.tsv … L14.tsv`：每课的单词表源文件（德语 \t 中文 \t 动词形式）。
- `data/original/articles.txt`：原创短文源文件，运行 `python3 scripts/build_articles.py` 生成 `public/dicts/de/article/*.json`。

## 致谢

- [zyronon/TypeWords](https://github.com/zyronon/TypeWords)（GPL-3.0）：原项目
- [gambolputty/german-nouns](https://github.com/gambolputty/german-nouns)（CC BY-SA 4.0）
