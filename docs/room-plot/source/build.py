import sys, re
t = open('template.html', encoding='utf-8').read()
data = open('data.json', encoding='utf-8').read().replace('</', '<\\/')
core = open('core.js', encoding='utf-8').read()
core = core[:core.index("if (typeof module")]
out = t.replace('/*DATA*/', data).replace('/*CORE*/', core)
open(sys.argv[1], 'w', encoding='utf-8').write(out)
print(len(out))
