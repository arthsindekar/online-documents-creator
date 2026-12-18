#!/bin/sh
# Rebuilds the .docx fixtures from the Word XML sources (needs the `zip` CLI and Node):
#   docx-src/       → sample.docx      (headings, marks, lists)
#   docx-image-src/ → with-image.docx  (text around an embedded PNG)
#   docx-src/ + 30MB of generated XML → bomb.docx (decompression bomb, ~30KB on disk)
set -e
cd "$(dirname "$0")"
build() { # build <source dir> <output name in this folder>
  out="$(pwd)/$2"
  rm -f "$out"
  (cd "$1" && zip -X -q -9 -r "$out" "[Content_Types].xml" _rels word)
}
build docx-src sample.docx
build docx-image-src with-image.docx

tmp=$(mktemp -d)
cp -R docx-src/. "$tmp"
node -e '
const para = "<w:p><w:r><w:t>" + "a".repeat(50) + "</w:t></w:r></w:p>";
const body = para.repeat(Math.ceil(30e6 / para.length));
require("fs").writeFileSync(process.argv[1] + "/word/document.xml",
  `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`);
' "$tmp"
build "$tmp" bomb.docx
rm -rf "$tmp"
