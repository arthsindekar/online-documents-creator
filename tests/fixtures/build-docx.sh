#!/bin/sh
# Rebuilds tests/fixtures/sample.docx from the Word XML in docx-src/ (needs the `zip` CLI).
set -e
cd "$(dirname "$0")/docx-src"
rm -f ../sample.docx
zip -X -q -r ../sample.docx "[Content_Types].xml" _rels word
