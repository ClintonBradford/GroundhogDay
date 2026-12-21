import json, sys, collections
d = json.load(open(sys.argv[1], encoding='utf8'))
cr = {k:v for k,v in d.items() if 'ingredients' in v['active']}
print('level=None ingredient keys:', collections.Counter(i['key'] for v in cr.values() for i in v['active']['ingredients'] if i['level'] is None))
print('crystal used:', sum(1 for v in cr.values() for i in v['active']['ingredients'] if i['key']=='goodtype_crystal'))
# how recipes change across levels
chg=collections.Counter(); nin=collections.defaultdict(list); mul=collections.defaultdict(list)
for v in cr.values():
    L=v['levels']
    for l in ['0','5','15','30']:
        nin[l].append(len(L[l]['ingredients'])); mul[l].append(L[l]['multiplier'])
    chg[tuple(len(L[l]['ingredients']) for l in ['0','5','15','30'])]+=1
import statistics as st
for l in ['0','5','15','30']: print('level',l,'mean ingredients',round(st.mean(nin[l]),2),'mean mult',round(st.mean(mul[l]),2))
print('ingredient-count trajectories (lvl0,5,15,30):', chg.most_common(8))
print('active level:', collections.Counter(v['active'].get('level') for v in cr.values()))
print('max refs (most-used intermediate):', sorted(((len(v['active']['references']),k) for k,v in d.items()), reverse=True)[:8])
print('final goods (unreferenced):', sum(1 for v in d.values() if not v['active']['references']))
print('desc example:', d['good_wood']['description'])
