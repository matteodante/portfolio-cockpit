# Takes the site's flight and turns it into the film's set: scene.ts from flight-scene.ts, with its own framing, text and story.
# python stage/make.py      SITE_COPY is the patched copy of the site, ../portfolio-film next to this repository by default
import json, os

here = os.path.dirname(os.path.abspath(__file__))
copy = os.path.abspath(os.environ.get("SITE_COPY", f"{here}/../../../portfolio-film")).replace("\\", "/")
s = open(f"{copy}/components/landing/flight/flight-scene.ts", encoding="utf8").read()


def sub(a, b, n=1):
    global s
    assert s.count(a) == n, (s.count(a), a)
    s = s.replace(a, b)


sub(
    "  pad: { x: number; y: number; height: number }\n}",
    "  pad: { x: number; y: number; height: number }\n  story: (index: number) => number\n  /** Runs once the camera and the suit are in place. */\n  after?: (i: number, t: number) => void\n}",
)
sub("import { storyAt } from '@/components/landing/flight/flight-path'\n", "")
sub("exhibit.update(storyAt(stop, index), frame.time)", "exhibit.update(frame.story(index), frame.time)")
# the exhibits fill the picture
sub(
    "4.7 / (2 * tangent * camera.aspect * (portrait ? 1 : 0.5))",
    "4.7 / (2 * tangent * camera.aspect * (portrait ? 1.05 : 0.565))",
)
sub("3.7 / (2 * tangent * (portrait ? 0.46 : 0.68))", "3.7 / (2 * tangent * (portrait ? 0.5 : 0.82))")
sub("side * width * 0.205", "side * width * 0.225")
sub("      carryProp(i, t)\n", "      carryProp(i, t)\n      frame.after?.(i, t)\n")
sub("renderer.shadowMap.type = THREE.PCFShadowMap", "renderer.shadowMap.type = THREE.PCFSoftShadowMap")
sub("setScalar(compact ? 1024 : 2048)", "setScalar(4096)")
sub(
    "        pad: { x: 32, y: 32, height: 30 },\n",
    "        pad: { x: 32, y: 32, height: 30 },\n        story: () => 0.5,\n",
)
sub(
    "      dispose,\n      set shadows",
    "      dispose,\n      scene,\n      camera,\n      renderer,\n      suit,\n      pilot,\n      exhibits,\n      station,\n      placeCamera,\n      set shadows",
)
# from the home page he is already flying; the Moon rises while the picture moves
sub("const leave = smooth(t, 0.05, 0.36)", "const leave = i < 0 ? 1 : smooth(t, 0.05, 0.36)")
sub("moon.group.visible = stop > last - 1\n", "moon.group.visible = stop > last - 0.7\n")
sub("above, -0.45 + Math", "above, (i < 0 ? -1.9 : -0.45) + Math")  # under the words, not over them
open(f"{here}/scene.ts", "w", encoding="utf8", newline="\n").write(s)
options = {
    "module": "esnext", "moduleResolution": "bundler", "target": "es2022", "skipLibCheck": True, "baseUrl": copy,
    "paths": {"@/*": ["./*"], "three": ["./node_modules/three"], "three/*": ["./node_modules/three/*"]},
}  # fmt: skip
json.dump({"compilerOptions": options}, open(f"{here}/tsconfig.json", "w"), indent=2)
