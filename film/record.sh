#!/bin/bash
# record.sh [arcs] [flight] [take]   records the game and the set, a few browsers at a time; all three without a name
cd "$(dirname "$0")" || exit 1
want() { [[ " ${PARTS:-arcs flight take} " == *" $1 "* ]]; }
PARTS="$*"
if want arcs; then # the opening's subjects that live in the game, in the 4:5 picture of arcs.py
  printf '%s\n' moon giant lava aurora night rings hole |
    xargs -P "${P:-3}" -I{} node shoot.mjs clip arc_{} 0 0.75 --width 1920 --height 2400 --sub 4 || exit 1
  node shoot.mjs clip arc_moon 0 4 --width 1920 --height 2400 --sub 3 --name arc_moonlong || exit 1
  # what the visor reflects
  mkdir -p out/arcs && node shoot.mjs still t6 0.1 && cp out/stills/t6-000.1.jpg out/arcs/hole.jpg || exit 1
fi
if want flight; then
  printf '%s\n' "t6 0.5 1" "t2 0.6 1.55" "t3 0.4 0.9" "t8 0.5 1" "t9 1.1 1.6" "t10 0 1.55" "t11 1 1.5" |
    xargs -P "${P:-3}" -I{} bash -c "node shoot.mjs clip {} --sub ${SUB:-20}" || exit 1
fi
if want take; then # hero.mjs first: it writes where he is, and stage.mjs takes him over from there
  node hero.mjs 42 48.5 --tail -40 --sub "${SUB:-10}" || exit 1
  printf '%s\n' "48.5 60" "60 68" "68 76" "76 88" |
    xargs -P 4 -I{} bash -c "node stage.mjs {} --sub ${SUB:-10}" || exit 1
fi
