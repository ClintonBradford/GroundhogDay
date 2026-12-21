# Extract the recipeData object literal from the archived recipedia JS without executing it.
import json, sys
src, out = sys.argv[1], sys.argv[2]
text = open(src, encoding='utf8').read()
start = text.index('recipeData={') + len('recipeData=')
data, end = json.JSONDecoder().raw_decode(text, start)
json.dump(data, open(out, 'w', encoding='utf8'), indent=1)
print('goods:', len(data))
