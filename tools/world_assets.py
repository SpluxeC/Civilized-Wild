"""Rebuild from an extracted Civilized Wild 10.12 directory."""
import hashlib,json,struct,sys
from pathlib import Path
src=Path(sys.argv[1])
out=Path('apps/web/public/world')
out.mkdir(exist_ok=True,parents=True)
def parse(path):
 b=path.read_bytes()
 n=struct.unpack_from('<I',b,12)[0]
 return json.loads(b[20:20+n]),b[28+n:]
def glb(j,b):
 j['buffers'][0]['byteLength']=len(b)
 text=json.dumps(j,separators=(',',':')).encode()
 text+=b' '*(-len(text)%4)
 return struct.pack('<4s4I',b'glTF',2,28+len(text)+len(b),len(text),0x4e4f534a)+text+struct.pack('<2I',len(b),0x004e4942)+b
def animate(j,b):
 m,data=parse(src/'motion/clips/adult.glb')
 assert j['nodes'][:22]==m['nodes'][:22]
 j['animations']=m['animations'][:2]
 for anim in j['animations']:
  for sampler in anim['samplers']:
   for field in ['input','output']:
    acc=dict(m['accessors'][sampler[field]])
    view=dict(m['bufferViews'][acc['bufferView']])
    pos=view.get('byteOffset',0)
    view['byteOffset']=len(b)
    b+=data[pos:pos+view['byteLength']]
    b+=bytes(-len(b)%4)
    acc['bufferView']=len(j['bufferViews'])
    j['bufferViews'].append(view)
    sampler[field]=len(j['accessors'])
    j['accessors'].append(acc)
 return glb(j,b)
registry=json.loads((src/'interface/source/registry.json').read_text())
owners=json.loads((src/'definitions.json').read_text())
priority={x['id']:owners[x['id']] for x in registry['assets'] if x.get('priority')=='A1'}
assert len(priority)==222
report={}
for name,key in dict(founder='look.prehistoric',oak='veg.tree.oak',pine='veg.tree.pine',food='veg.shrub.berry_bush',fiber='veg.forage.fiber_patch',wood='env.natural_debris.fallen_branch',stone='env.rock_mesh.small_rock',cover='veg.groundcover.fern',grass='veg.groundcover.short_grass').items():
 base=src/priority.get(key,'cast')
 records=[]
 for lod in [1,2]:
  path=next(base.rglob(f'{key}.lod{lod}.glb'))
  j,b=parse(path)
  p=j['meshes'][0]['primitives'][0]
  a=j['accessors'][p['attributes']['POSITION']]
  assert a['max'][1]>a['min'][1]
  if name=='founder':
   assert 1.65<a['max'][1]<2 and len(j['skins'][0]['joints'])==22
   payload=animate(j,b)
  else:payload=path.read_bytes()
  (out/f'{name}{lod}.glb').write_bytes(payload)
  records.append(dict(source=str(path.relative_to(src)),sha256=hashlib.sha256(payload).hexdigest(),triangles=j['accessors'][p['indices']]['count']//3,meters=[a['min'],a['max']]))
 assert records[0]['triangles']>=records[1]['triangles']
 report[name]=records
Path('content/world-assets.json').write_text(json.dumps(dict(priority=priority,models=report),indent=2))
# Trace every A1 priority to an actual pack record, including non-mesh states.
paths=json.loads((src/'paths.json').read_text())
inventory={}
for pack in sorted(set(priority.values())):
 data=json.loads((src/pack/'manifest.json').read_text())
 for record in data.get('assets',data.get('records')):
  key=record['id']
  if key not in priority:continue
  files=record.get('files',[])
  for name in files:
   logical=pack+'/'+name
   assert (src/paths.get(logical,logical)).is_file(),logical
  inventory[key]=dict(pack=pack,files=files,category=record.get('category'),representation=record.get('representation',record.get('mode','runtime')))
assert inventory.keys()==priority.keys()
(out/'meadow.png').write_bytes((src/'pack/assets/env/terrain_material/env.terrain_material.meadow_soil.base.png').read_bytes())
Path('content/a1-inventory.json').write_text(json.dumps(inventory,indent=2))
