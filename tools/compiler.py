import json, hashlib, pathlib, sys, collections
from decimal import Decimal
src=pathlib.Path(sys.argv[1]); out=pathlib.Path(sys.argv[2]); out.mkdir(parents=True,exist_ok=True)
files={p.stem.removeprefix('New_Game_'):p for p in src.glob('New_Game_*.json')}
def load(n): return json.loads(files[n].read_text())
r,t,d,a,p,s,n,e,f=map(load,['Resource_Balance','Technology_Tree','Digital_Content','Master_Asset_Registry','Production_Balance','Survival_Balance','NPC_Balance','Economy_Balance','Final_Balance'])
issues=[]; checks=collections.Counter()
def check(ok,kind,detail):
 checks[kind]+=1
 if not ok: issues.append({'kind':kind,'detail':str(detail)})
def idx(rows,key='id'):
 z={}
 for row in rows:
  k=row[key];check(k not in z,'unique_id',k);z[k]=row
 return z
def normalize(v):
 if isinstance(v,list):return [normalize(x) for x in v]
 if isinstance(v,dict):return {k:('Digital' if k in ('age','minimum_age') and x=='Modern' else normalize(x)) for k,x in v.items()}
 return v
I,R,O,B,T,N,A=map(idx,[r['items'],r['recipes'],r['resource_operations'],r['construction_material_ledger'],t['technologies'],n['professions'],a['assets']])
def extensions(rows):return idx([dict(x,extension_id=x['id']+'@'+x['unlock']) for x in rows],'extension_id')
X=extensions(n['profession_extensions'])
J=idx(p['jobs']); P=idx(p['facilities']); M=idx(r['research_material_ledger']); V=idx(a['items'],'item_id'); W=idx(a['facilities'],'source_id'); E=idx(e['item_price_anchors']); G=idx(e['profession_wages']); Q=idx(n['job_skill_mappings']); D={k:(extensions(d[k]) if k=='profession_extensions' else idx(d[k])) for k in ['items','recipes','buildings','professions','profession_extensions','resource_sources','technologies']}
for base,other,label in [(I,V,'item visuals'),(B,W,'facility visuals'),(B,P,'facility production'),(T,M,'research materials'),(I,E,'economy anchors'),(I,f['anchors'],'final anchors'),(N,G,'wages'),(J,Q,'job skills'),(J,{**R,**O,**T},'jobs')]:check(set(base)==set(other),'coverage',label)
for base,k in [(I,'items'),(R,'recipes'),(B,'buildings'),(N,'professions'),(X,'profession_extensions'),(O,'resource_sources'),(T,'technologies')]:
 check(set(D[k])=={i for i,x in base.items() if x.get('age') in ('Modern','Digital')},'digital_coverage',k)
for group in [I,R,O,B,N,X]:
 for i,x in group.items():check(x['unlock']=='BASE' or x['unlock'] in T,'unlock',i+':'+str(x['unlock']))
for i,x in X.items():check(x['id'] in N,'extension_profession',i)
for i,x in T.items():
 for q in x['prerequisites']:check(q in T,'prerequisite',i+':'+q)
seen=set(); active=set()
def visit(i):
 if i in active:check(False,'cycle',i);return
 if i in seen or i not in T:return
 active.add(i)
 for q in T[i]['prerequisites']:visit(q)
 active.remove(i);seen.add(i)
for i in T:visit(i)
check(len(seen)==360,'graph','technology traversal')
def refs(v,owner):
 for k in v:check(k in I,'item_reference',owner+':'+k)
for i,x in R.items():
 for k in ['outputs','required_items','retained_inputs']:refs(x[k],i)
 for o in x['options']:refs(o['balanced_consumed'],i)
for i,x in O.items():
 for k in ['outputs','required_items','balanced_consumed_inputs']:refs(x[k],i)
 for b in x['required_buildings']:check(b in B,'facility_reference',i+':'+b)
for i,x in B.items():
 for o in x['cost_options']:refs(o['materials'],i)
for i,x in M.items():
 for o in x['options']:
  for k in ['consumable_samples','retained_tools_and_reference_items','virtual_references']:refs(o[k],i)
for i,x in I.items():check(type(x['unit_mass_g']) is int and x['unit_mass_g']>=0,'mass',i)
for x in [*V.values(),*W.values()]:
 if x.get('asset_id') is not None:check(x['asset_id'] in A,'asset_reference',x['asset_id'])
for g in t['advancement_gates']:
 for i in g['direct_technology_ids']:check(i in T,'gate_reference',i)
quotes={(x['id'],x['option']):x for x in f['quotes']};check(len(quotes)==len(f['quotes'])==781,'quote_count','781')
for i,x in R.items():
 for o in x['options']:check((i,o['option_index']) in quotes,'quote_reference',i)
def join(base,**layers):return [dict(definition=normalize(x),**{k:normalize(v[i]) for k,v in layers.items() if i in v}) for i,x in base.items()]
content={'schema_version':1,'status':'candidate_not_runtime_approved','source_sha256':{files[k].name:hashlib.sha256(files[k].read_bytes()).hexdigest() for k in ['Resource_Balance','Technology_Tree','Digital_Content','Master_Asset_Registry','Production_Balance','Survival_Balance','NPC_Balance','Economy_Balance','Final_Balance']},'items':join(I,visual=V,economy=E,final_price=f['anchors'],period=D['items']),'recipes':join(R,production=J,workforce=Q,period=D['recipes']),'facilities':join(B,production=P,visual=W,period=D['buildings']),'technologies':join(T,materials=M,production=J,workforce=Q,period=D['technologies']),'operations':join(O,production=J,workforce=Q,period=D['resource_sources']),'professions':join(N,wage=G,period=D['professions']),'profession_extensions':join(X,period=D['profession_extensions']),'assets':list(A.values()),'gates':t['advancement_gates'],'ages':t['ages'],'final_quotes':f['quotes'],'overlays':{'resource_rules':r['rules'],'production_rules':p['rules'],'survival':{k:v for k,v in s.items() if k!='validation'},'npc_rules':n['rules'],'housing':n['housing_profiles'],'economy_rules':e['rules'],'trade_routes':e['trade_routes'],'services':e['service_capacity_profiles'],'final_rules':f['rules'],'equipment_wear':p['equipment_wear'],'asset_mappings':a['mappings'],'mechanical_candidates':a['mechanical_candidates'],'asset_contract':a['production_contract']}}
content=normalize(content)
report={'checks':dict(checks),'total_checks':sum(checks.values()),'issues':issues,'counts':{k:len(content[k]) for k in ['items','recipes','facilities','technologies','operations','professions','profession_extensions','assets','gates','final_quotes']}}
for name,obj in [('New_Game_Compiled_Content.json',content),('New_Game_Content_Validation.json',report)]: (out/name).write_text(json.dumps(obj,indent=2,ensure_ascii=False)+'\n')
print(json.dumps(report,indent=2)[:12000])
if issues: sys.exit(1)
