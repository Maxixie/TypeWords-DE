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

for f in "$@"; do
  case "$f" in
    *.[Pp][Dd][Ff]) [ -f "$f" ] && [ -r "$f" ] || { echo "无法读取文件: $f" >&2; exit 1; } ;;
    *) echo "请选择本地 PDF 文件: $f" >&2; exit 1 ;;
  esac
done

DOCLING_VERSION=2.156.0
if [ ! -x "$VENV/bin/python" ]; then
  python3 -m venv "$VENV"
fi
if [ ! -x "$VENV/bin/docling" ] || ! "$VENV/bin/python" -c \
  'import importlib.metadata as m, sys; sys.exit(m.version("docling") != sys.argv[1])' "$DOCLING_VERSION" 2>/dev/null; then
  "$VENV/bin/python" -m pip install -q "docling==$DOCLING_VERSION"
fi

mkdir -p "$OUT"
for f in "$@"; do
  echo "转换: $f"
  case "$f" in /*) ;; *) f="$PWD/$f" ;; esac
  "$VENV/bin/docling" "$f" --to md --output "$OUT"
done
echo "完成，Markdown 在: $OUT"
