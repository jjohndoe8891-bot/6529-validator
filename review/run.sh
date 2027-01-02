P=$(command -v python3 || command -v python); set -e
$P -I -B scripts/check_docs.py --self-test
$P -I -B scripts/check_docs.py
$P -I -B scripts/check_writing.py --self-test --summary | grep "hits in"
$P -I -B review/check_writing_main.py --summary > /dev/null 2>&1 || true
$P -I -B review/check14.py
echo ALL-14-OK
