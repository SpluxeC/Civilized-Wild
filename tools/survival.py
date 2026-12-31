"""Project Prehistoric through Mechanized definitions into browser data after P6 validation."""
from pathlib import Path
import json
out=Path('.generated')
p=json.loads((out/'New_Game_Compiled_Content.json').read_text())
items=json.loads((out/'slice.json').read_text())['items']
survival=p['overlays']['survival']
slots={'primitive_hoe':'main_hand','polished_hoe':'main_hand','polished_pick':'main_hand','polished_axe':'main_hand','woven_clothing':'torso','woven_legwear':'legs','leather_footwear':'feet','fiber_headwrap':'head','carrying_bag':'accessory'}
slots.update(dict.fromkeys(['bronze_axe','bronze_hoe','bronze_pick','bronze_knife','cultivation_tool'],'main_hand'))
slots.update(dict.fromkeys(['iron_axe','iron_hoe','iron_pick','iron_sickle','iron_knife','reinforced_iron_pick'],'main_hand'))
slots["iron_sickle"]="off_hand"
slots.update(dict.fromkeys(['steel_axe','steel_pick','steel_utility_knife','improved_plow'],'main_hand'))
def early(k):
 return [r for r in p[k] if (d:=r['definition'])['age']=='Prehistoric' or d['age'] in ('Neolithic','Bronze','Iron','Medieval','Renaissance','Industrial','Mechanized')]
for r in early('items'):
 d=r['definition']
 if d['age']!='Prehistoric':
  items[d['id']]=dict(name=d['name'],grams=d['unit_mass_g'],ml=d['bulk_ml_per_unit_proposed'],stack=d['stack_limit'],slot=slots.get(d['id']))
 items[d['id']].update(life=round((d['shelf_life_game_days'] or 0)*1440),wear=0,food=0)
for r in survival['food_records']:
 if r['id'] in items and r['access']=='direct_game_food':items[r['id']]['food']=r['reference_milli_game_credits_per_unit']
for r in p['overlays']['equipment_wear']:
 if r['id'] in items:items[r['id']]['wear']=r['wear_bp_per_active_hour']
jobs=[]
for kind in ['operations','recipes','facilities','technologies']:
 for row in early(kind):
  d=row['definition'];work=row['production']
  for opt in (row.get('materials',d).get('options') or d.get('cost_options') or [{}]):
   costs=opt.get('balanced_consumed',opt.get('materials',opt.get('consumable_samples',d.get('balanced_consumed_inputs',{}))))
   tools=set(d.get('required_items',[])+d.get('retained_inputs',[])+list(opt.get('retained_tools_and_reference_items',{})))-costs.keys()
   assert set(opt.get('virtual_references',{})) <= {'observation_note'} and all(v==1 for v in opt.get('retained_tools_and_reference_items',{}).values())
   jobs.append(dict(observation=bool(opt.get('virtual_references')),era=d['age'],id=d['id'],name=d.get('name',d['id'].removeprefix('r_').replace('_',' ')),kind=kind,option=opt.get('option_index',1),cost=costs,tools=sorted(tools),station=work.get('station','hand'),buildings=d.get('required_buildings',[]),requires=d.get('prerequisites',[])+([d['unlock']] if d.get('unlock','BASE')!='BASE' else []),minutes=work.get('base_min',work.get('construction_work_min')),output=d.get('outputs',{}),size=d.get('footprint',[1,1]),salvage=opt.get('max_salvage_mass_g_at_full_condition',0)))
assert len({(j['id'],j['option']) for j in jobs})==len(jobs)
assert all(isinstance(j['minutes'],int) for j in jobs)
for j in jobs:
 assert set([*j['cost'],*j['output'],*j['tools']])<=items.keys(),j
stores={r['definition']['id']:r['definition']['stock_capacity'] for r in early('facilities') if r['definition']['stock_capacity']}
# Provisional cargo bays use the existing loading-area storage policy.
for bay in ('vehicle_garage','hangar'):stores[bay]=dict(stores['factory_loading_area'],mass_g=240000,bulk_ml=480000,slot_limit=24)
(out/'survival.json').write_text(json.dumps(dict(routes={r['id']:r for r in p['overlays']['trade_routes'] if r['age'] in ('Bronze','Iron','Renaissance','Industrial','Mechanized')},items=items,stores=stores,profiles={c["id"]:c for c in survival["crop_profiles"][:23]},jobs=jobs,gate=p['gates'][0],bronze=p['gates'][1],iron=p['gates'][2],medieval=p['gates'][3],renaissance=p['gates'][4],industrial=p['gates'][5],mechanized=p['gates'][6],digital=p['gates'][7],services=[r for r in p['overlays']['services'] if r['age'] in ('Iron','Medieval','Renaissance','Industrial','Mechanized')],crop=survival['crop_profiles'][0])))
