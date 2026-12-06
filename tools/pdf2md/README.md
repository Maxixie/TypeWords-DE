# 课本 PDF → Markdown 工具

用开源项目 [Docling](https://github.com/docling-project/docling)（IBM，MIT 许可，可以和本仓库的 GPL-3.0 一起用）把课本 PDF 转成 Markdown，方便以后从里面整理每课的词表。

## 使用（Mac 终端）

```bash
cd ~/TypeWords-DE
tools/pdf2md/pdf2md.sh ~/Downloads/Schritte-plus-Neu-A2.1.pdf
```

- 第一次运行会自动在 `.venv-pdf/` 里安装 Docling，需要几分钟，以后就不用再装了。
- 扫描版 PDF 也能用，Docling 会自动做文字识别（OCR）。
- 结果保存在 `data/private/md/`。

## 版权提醒（重要）

- `data/private/` 已加入 `.gitignore`，**转换出来的课本全文不会被提交到公开仓库**。请只放在自己电脑上，或放进私有仓库。
- 公开仓库里只放从中整理出的**词表（单词 + 我们自己写的中文释义）**，和之前的做法一样。课本里的课文、对话、例句不能公开。

## 下一步

转换好之后，告诉 Claude 文件位置（或者上传 md 文件），就可以按之前的格式整理出 `data/schritte/Lxx.tsv` 词表。
