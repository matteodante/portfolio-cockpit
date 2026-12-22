#!/bin/bash
# Every Blender picture of the birth of the ship. BLENDER is the program, CYCLES the device (OPTIX, METAL...).
# A stopped run goes on where it was.
cd "$(dirname "$0")" || exit 1
export PREFILTER=NONE QUALITY=FAST
for a in "wire 0 124 1" "pos 84 124 1" "clay 84 275 1" "noise 175 275 1" "render 178 412 1"; do
  "${BLENDER:-blender}" -b --factory-startup -P birth.py -- $a || exit 1
done
