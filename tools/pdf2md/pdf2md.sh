#!/usr/bin/env bash
# 把课本 PDF 转成 Markdown（使用 IBM Docling，MIT 许可：https://github.com/docling-project/docling）
# 用法：tools/pdf2md/pdf2md.sh 课本.pdf [更多.pdf ...]
# 输出：data/private/md/<文件名>.md   ← 已被 .gitignore 忽略，不会上传到公开仓库
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
VENV="$ROOT/.venv-pdf"
OUT="$ROOT/data/private/md"

if [ $# -eq 0 ]; then
  echo "用法: $0 课本.pdf [更多.pdf ...]"; exit 1
fi

if [ ! -x "$VENV/bin/docling" ]; then
  echo "首次运行：正在安装 Docling（约几分钟，只需一次）..."
  python3 -m venv "$VENV"
  "$VENV/bin/pip" install -q --upgrade pip
  "$VENV/bin/pip" install -q docling
fi

mkdir -p "$OUT"
for f in "$@"; do
  echo "转换: $f"
  "$VENV/bin/docling" "$f" --to md --output "$OUT"
done
echo "完成，Markdown 在: $OUT"
