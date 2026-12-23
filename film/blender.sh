#!/bin/bash
# Every Blender picture of the film: the subjects of the opening, then the birth of the ship. BLENDER is the program.
# A stopped run goes on where it was. After every subject comes the last frame that the cut uses.
cd "$(dirname "$0")" || exit 1
run() { "${BLENDER:-blender}" -b --factory-startup -P "$@" || exit 1; }
for s in xray:44 visor:44 nozzle:44 plate:44 pages:44 film:44 thread:44 \
  fabric:27 blueprint:27 prop:27 thermal:27 hatch:27 wire:13 clay:13; do
  run arcs.py -- "${s%:*}" 0 "${s#*:}" 1 100 40
done
run born.py -- wire 0 56 1
run born.py -- clay 55 110 1
run born.py -- render 109 219 1
