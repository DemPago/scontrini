#!/usr/bin/env python3
"""Rigenera src/assets/cities.json dai file di https://download.geonames.org/export/dump/ (CC BY 4.0).

Uso: python3 -I scripts/build-cities.py <cartella con cities15000.zip, cities1000.zip, alternateNamesV2.zip>
"""
import io, json, sys, zipfile

src = sys.argv[1]

def lines(name, member=None):
    with zipfile.ZipFile(f'{src}/{name}.zip') as z, z.open(member or f'{name}.txt') as f:
        yield from io.TextIOWrapper(f, encoding='utf-8')

# Nel mondo le città sopra i 15.000 abitanti, in Italia anche i comuni piccoli.
cities = {}
for source, keep in (('cities15000', lambda c: True), ('cities1000', lambda c: c == 'IT')):
    for line in lines(source):
        f = line.rstrip('\n').split('\t')
        # PPLX sono quartieri.
        if keep(f[8]) and f[7] != 'PPLX':
            cities[f[0]] = [f[1], f[8], int(f[14] or 0)]

# Nome italiano (Londra, Torino), preferendo quello segnato come principale.
italian = {}
for line in lines('alternateNamesV2'):
    f = line.rstrip('\n').split('\t')
    if f[2] != 'it' or f[1] not in cities:
        continue
    preferred, short, colloquial, historic = (f + [''] * 8)[4:8]
    if colloquial == '1' or historic == '1':
        continue
    score = (preferred == '1', short == '1')
    if f[1] not in italian or score > italian[f[1]][0]:
        italian[f[1]] = (score, f[3])

seen, out = set(), []
for key, (name, country, _) in sorted(cities.items(), key=lambda kv: -kv[1][2]):
    name = italian.get(key, (None, name))[1]
    if (name, country) not in seen:
        seen.add((name, country))
        out.append([name, country])

json.dump(out, sys.stdout, ensure_ascii=False, separators=(',', ':'))
