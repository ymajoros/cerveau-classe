"""Checks that every French key used by the frontend has a translation in nl, en and ro.
Usage: python3 tools/i18n_check.py   (exit code 1 when a key is missing)"""
import glob, os, re, sys

SRC = os.path.join(os.path.dirname(__file__), '..', 'frontend', 'src')
keys = set()
for path in glob.glob(SRC + '/*.ts') + glob.glob(SRC + '/*.html'):
    text = open(path).read()
    keys |= set(re.findall(r"(?<![\w.$])t\(\s*'([^']*)'", text))
text = open(SRC + '/animals.ts').read()
keys |= set(re.findall(r"animal\('([^']*)'", text))
keys |= set(re.findall(r"'([^']*)'", re.search(r"animalFeatureKeys = \[(.*?)\]", text).group(1)))
keys |= set(re.findall(r"'([^']*)'", re.search(r"stepNames=\[(.*?)\]", open(SRC + '/exercise.ts').read()).group(1)))
keys |= set(re.findall(r"'([^']+)'", open(SRC + '/bonus-extension.ts').read()))
keys |= set(re.findall(r"'([^']*)'", re.search(r"of \[('Baisse'.*?)\]", open(SRC + '/bonus.html').read()).group(1)))
keys.discard('')
missing = 0
for lang in ['nl', 'en', 'ro']:
    have = set(re.findall(r"^\s*'((?:[^'\\]|\\.)*)'\s*:", open(f'{SRC}/i18n/{lang}.ts').read(), re.M))
    for key in sorted(keys - have):
        print(f'{lang}: missing {key}')
        missing += 1
    unused = have - keys
    if unused:
        print(f'{lang}: {len(unused)} unused key(s)')
print(f'{len(keys)} keys, {missing} missing')
sys.exit(1 if missing else 0)
