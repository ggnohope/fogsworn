#!/bin/sh
# Rebuilds client/public/scene from the scripts in this folder.
set -e
cd "$(dirname "$0")"
mkdir -p build
CFLAGS="-O3 -march=native -ffast-math"
gcc $CFLAGS -pthread bake.c -lm -o build/bake
gcc $CFLAGS lod.c -lm -o build/lod
gcc $CFLAGS sky.c -lm -o build/sky
node sculpt.mjs
build/lod build/body.bin build/body.m 9500 .5 arms
build/lod build/chair.bin build/chair.m 2600 .8
for h in raven stag wolf owl boar swan horse hedgehog serpent fish; do build/lod build/helm-$h.bin build/helm-$h.m 4200 .3; done
for p in sword broken lantern; do build/lod build/$p.bin build/$p.m 0 .2; done
node world.mjs
build/bake
build/sky
python3 pack.py
