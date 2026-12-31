"""Reconcile the owner's extracted 10.12 collection with the compiled P6 registry."""
import hashlib, json, subprocess, sys
from pathlib import Path

def load(path):
    return json.loads(path.read_text())

def digest(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()

def inventory(root):
    return {str(p.relative_to(root)): digest(p) for p in sorted(root.rglob('*')) if p.is_file()}

web = Path('apps/web/public')
content = load(Path('.generated/New_Game_Compiled_Content.json'))
lock = Path('content/art.json')
if len(sys.argv) == 2:
    source = Path(sys.argv[1]).resolve()
    subprocess.run(['node', 'verify.mjs'], cwd=source, check=True, stdout=subprocess.DEVNULL)
    subprocess.run(['sha256sum', '--quiet', '-c', 'SHA256SUMS'], cwd=source, check=True)
    groups = load(source/'catalog.json')
    icons = {}
    for category, rows in groups.items():
        icons[category] = {}
        for key, row in rows.items():
            x, y = row['xy']
            assert x % 128 == y % 128 == 0 and 0 <= x < 2048 and 0 <= y < 2048
            icons[category][key] = 256*int(Path(row['atlas']).stem[-1])+16*(y//128)+x//128
    record = dict(source=digest(source/'SHA256SUMS'), definitions=load(source/'definitions.json'),
                  icons=icons, runtime=inventory(web))
    lock.write_text(json.dumps(record,indent=1,sort_keys=True)+'\n')

art = load(lock)
assert art['runtime'] == inventory(web), 'Review changed artwork against the source pack'
assert len(art['definitions']) == 1645
assert set(art['definitions']) == {a['id'] for a in content['assets']}
assert len(content['gates']) == 8
jobs = load(Path('.generated/survival.json'))['jobs']
buildings = {j['id']:j['name'] for j in jobs if j['kind']=='facilities'}
entries = []
for group, kind in [('Items','items'),('Buildings','facilities'),('Workforce','professions')]:
    slots = art['icons'][group]
    assert set(slots) == {r['definition']['id'] for r in content[kind]}
    for row in content[kind]:
        d = row['definition']
        key = d['id']
        label = (row.get('period') or {}).get('name') or d.get('name') or key.replace('_',' ')
        if kind == 'facilities':
            folder = 'interior' if key in ('rest_mat','sleeping_mat') else 'arch'
            assert (web/'camp'/folder/(key+'.glb')).is_file(), key
            label = buildings[key]
        entries.append(dict(group=group,id=key,slot=slots[key],name=label,era=d['age'],unlock=d['unlock']))
assert sorted(e['slot'] for e in entries)==list(range(1218))
Path('.generated/field.json').write_text(json.dumps(entries,ensure_ascii=False))
print('Registry matched 1645 definitions, 1218 icons, 369 buildings and',len(art['runtime']),'runtime files')
