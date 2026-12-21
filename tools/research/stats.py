import json, sys, collections, statistics as st
d = json.load(open(sys.argv[1], encoding='utf8'))
base = [k for k,v in d.items() if 'ingredients' not in v['active']]
crafted = {k:v for k,v in d.items() if 'ingredients' in v['active']}
print('base/raw goods:', len(base)); print('  ', sorted(base))
print('crafted:', len(crafted))
# ingredient keys not in data (wildcards?)
ing_keys = collections.Counter(i['key'] for v in crafted.values() for i in v['active']['ingredients'])
print('ingredient keys not goods:', [k for k in ing_keys if k not in d])
print('ingredient count dist:', collections.Counter(len(v['active']['ingredients']) for v in crafted.values()))
print('distinct ingredient-level values:', collections.Counter(i['level'] for v in crafted.values() for i in v['active']['ingredients']))
# depth
memo={}
def depth(k):
    if k in memo: return memo[k]
    v=d.get(k)
    if not v or 'ingredients' not in v['active']: memo[k]=0; return 0
    memo[k]=0
    memo[k]=1+max(depth(i['key']) for i in v['active']['ingredients']); return memo[k]
dd=collections.Counter(depth(k) for k in crafted); print('depth dist:', sorted(dd.items()))
for D in sorted(dd):
    vals=[crafted[k]['active']['value'] for k in crafted if depth(k)==D]
    mults=[crafted[k]['active']['total_multiplier'] for k in crafted if depth(k)==D]
    mats=[sum(crafted[k]['active']['materials'].values()) for k in crafted if depth(k)==D]
    print(f' depth {D}: n={len(vals)} value median={st.median(vals):.0f} range={min(vals)}-{max(vals)} total_mult med={st.median(mults):.2f} base-units med={st.median(mats)}')
print('raw values:', {k:d[k]['active']['value'] for k in base})
print('level keys:', collections.Counter(l for v in crafted.values() for l in v.get('levels',{})))
print('per-level multipliers sample:', collections.Counter(round(x['multiplier'],2) for v in crafted.values() for x in v.get('levels',{}).values()).most_common(12))
# check value = sum(ingredient values)*multiplier?
ok=0;bad=[]
for k,v in crafted.items():
    a=v['active']; s=sum(d[i['key']]['active']['value'] for i in a['ingredients'] if i['key'] in d)
    lv=v.get('levels',{}).get(str(a.get('level',0)),{})
    m=lv.get('multiplier')
    if m and abs(s*m-a['value'])<=max(2,0.02*a['value']): ok+=1
    else: bad.append((k,s,m,a['value']))
print('value == sum(ingredient values) * level multiplier:', ok, 'of', len(crafted)); print('  mismatches sample:', bad[:6])
