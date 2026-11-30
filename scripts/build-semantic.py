#!/usr/bin/env python3
"""Offline semantic-rank builder for Semantic City.

Model: GloVe 6B 100d (Wikipedia 2014 + Gigaword 5), Stanford NLP, released under the
Public Domain Dedication and License (PDDL 1.0). Download (no API, runs fully offline afterwards):
  https://github.com/RaRe-Technologies/gensim-data/releases/download/glove-wiki-gigaword-100/glove-wiki-gigaword-100.gz
Usage:  python3 scripts/build-semantic.py /path/to/glove-wiki-gigaword-100.gz
Output: data/semantic/<id>.txt.gz - one word per line, line N = semantic rank N (line 1 is the secret).
"""
import gzip, json, os, re, sys
import numpy as np

VOCAB = 20000
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
secrets = json.load(open(os.path.join(root, 'data/semantic-secrets.json')))
blocked = set(json.load(open(os.path.join(root, 'data/semantic-blocklist.json'))))
alpha = re.compile(r'^[a-z]{2,}$')

words, vecs = [], []
with gzip.open(sys.argv[1], 'rt', encoding='utf8') as f:
    first = f.readline().split()
    if len(first) > 2:  # no header line
        f.seek(0)
    for line in f:
        p = line.rstrip().split(' ')
        w = p[0]
        if not alpha.match(w) or w in blocked:
            continue
        words.append(w); vecs.append(np.asarray(p[1:], dtype=np.float32))
        if len(words) >= VOCAB:
            break
M = np.vstack(vecs); M /= np.linalg.norm(M, axis=1, keepdims=True)
idx = {w: i for i, w in enumerate(words)}
print(f'vocabulary: {len(words)} words')
out = os.path.join(root, 'data/semantic'); os.makedirs(out, exist_ok=True)
bad = 0
for s in secrets:
    w = s['word']
    if w not in idx:
        print(f'!! {w} not in vocabulary'); bad += 1; continue
    sims = M @ M[idx[w]]
    order = np.argsort(-sims, kind='stable')
    ranked = [words[i] for i in order]
    assert ranked[0] == w
    with gzip.open(os.path.join(out, f"{s['sem']:03d}.txt.gz"), 'wt', encoding='utf8', compresslevel=9) as g:
        g.write('\n'.join(ranked))
    print(f"{s['sem']:3d} {w:10s} [{s['cat']}] -> " + ', '.join(ranked[1:11]))
sys.exit(1 if bad else 0)
