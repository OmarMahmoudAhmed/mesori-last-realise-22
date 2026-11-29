import json, re, subprocess
def _nest(flat):
    out = {}
    for k, v in flat.items():
        cur = out
        for p in k.split('.')[:-1]: cur = cur.setdefault(p, {})
        cur[k.split('.')[-1]] = v
    return out
def _merge(p, n):
    data = json.load(open(p, encoding='utf-8'))
    def deep(d, x):
        for k, v in x.items():
            if isinstance(v, dict): deep(d.setdefault(k, {}), v)
            else: d[k] = v
    deep(data, n)
    open(p, 'w', encoding='utf-8').write(json.dumps(data, ensure_ascii=False, indent=2) + '\n')
def run(path, sig_regex, items):
    """items: (kind 'sub'|'line', search, replacement, expected_count, key, ar, en). key None = no locale entry."""
    src = open(path, encoding='utf-8').read()
    original = subprocess.run(['git','show',f'HEAD:{path}'], capture_output=True, text=True, encoding='utf-8').stdout
    sig = re.search(sig_regex, src, re.M)
    assert sig, ('no signature', path)
    lines = src.split('\n'); AR, EN, errors = {}, {}, []
    for kind, search, repl, expected, key, ar, en in items:
        if kind == 'line':
            idx = [i for i, l in enumerate(lines) if l.strip() == search]
            if len(idx) != expected: errors.append((search[:40], len(idx))); continue
            for i in idx:
                indent = lines[i][:len(lines[i]) - len(lines[i].lstrip())]
                lines[i] = indent + repl
        else:
            joined = '\n'.join(lines); c = joined.count(search)
            if c != expected: errors.append((search[:40], c)); continue
            lines = joined.replace(search, repl).split('\n')
        if key:
            if '{{' not in ar: assert ar in original, ('ar not in original', key, ar)
            AR[key] = ar; EN[key] = en
    if errors:
        print('NOT WRITTEN', path, errors); return False
    new = '\n'.join(lines)
    new = new.replace(sig.group(0), sig.group(0) + '  const { t } = useTranslation();\n', 1)
    i = new.index('\nimport ') + 1
    new = new[:i] + "import { useTranslation } from 'react-i18next';\n" + new[i:]
    open(path, 'w', encoding='utf-8').write(new)
    _merge('src/i18n/locales/ar-EG.json', _nest(AR))
    _merge('src/i18n/locales/en-US.json', _nest(EN))
    print('written', path, 'keys', len(AR))
    return True
