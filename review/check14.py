"""Review of 6529-validator#14 on current main: the two requested cases, and main vs PR on every real page."""
import importlib.util, pathlib, re, subprocess, sys, tempfile
ROOT = pathlib.Path(__file__).resolve().parents[1]
def load(name, path):
    s = importlib.util.spec_from_file_location(name, path); m = importlib.util.module_from_spec(s); s.loader.exec_module(m); return m
docs = load('docs_pr', ROOT / 'scripts/check_docs.py'); docs0 = load('docs_main', ROOT / 'review/check_docs_main.py')
wr = load('wr_pr', ROOT / 'scripts/check_writing.py'); wr0 = load('wr_main', ROOT / 'review/check_writing_main.py')
def hits(mod, text):
    with tempfile.TemporaryDirectory() as d:
        p = pathlib.Path(d) / 'guide.md'; p.write_text(text, encoding='utf-8')
        return [h['line'] for h in mod.check(p, 'guide.md')]
BAD = 'This is a robust statement.'
cases = {
    'unclosed ```': (f'{BAD}\n\n```text\n{BAD}\n[x](missing.md)\n\n{BAD}\n', [1, 2], [1]),
    'unclosed ~~~~ with shorter ~~~': (f'{BAD}\n\n~~~~\n{BAD}\n~~~\n{BAD}\n', [1, 2], [1]),
    'four spaces + ```': (f'Text.\n\n    ```\n\n{BAD}\n', [1, 2, 3, 4, 5], [5]),
    'four spaces + ~~~': (f'Text.\n\n    ~~~\n\n{BAD}\n', [1, 2, 3, 4, 5], [5]),
    'four spaces do not close a block': (f'```\n{BAD}\n    ```\n{BAD}\n```\n\n{BAD}\n', [6, 7], [7]),
}
bad = 0
for name, (text, lines, want) in cases.items():
    a, b = [n for n, _ in docs.prose(text)], hits(wr, text)
    ok = a == lines and b == want; bad += not ok
    print('ok  ' if ok else 'FAIL', name, '| docs', a, '| writing', b, '|| main: docs', [n for n, _ in docs0.prose(text)], 'writing', hits(wr0, text))
pages = [p for p in sorted(ROOT.rglob('*.md')) if not {'.git', 'target', 'node_modules', 'review'} & set(p.relative_to(ROOT).parts)]
diff, deep = [], []
for p in pages:
    t = p.read_text(encoding='utf-8')
    if list(docs.prose(t)) != list(docs0.prose(t)): diff.append(('docs', p.name))
    if list(wr.blocks(t.splitlines())) != list(wr0.blocks(t.splitlines())): diff.append(('writing', p.name))
    deep += [f'{p.name}:{n}' for n, l in enumerate(t.splitlines(), 1) if re.match(r'^(\t| {4,})(`{3,}|~{3,})', l)]
print('pages', len(pages), '| read differently:', diff, '| fences indented by 4+:', deep)
sys.exit(bool(bad))
