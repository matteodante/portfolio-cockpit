// Blender reads plain glTF: undo the web compression of the two models without touching their geometry.
import { NodeIO } from '@gltf-transform/core'
import {
  ALL_EXTENSIONS,
  EXTMeshoptCompression,
  KHRMeshQuantization,
} from '@gltf-transform/extensions'
import { dequantize } from '@gltf-transform/functions'
import { MeshoptDecoder } from 'meshoptimizer'
import path from 'node:path'
import { here, out } from './lib.mjs'
await MeshoptDecoder.ready
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
for (const m of ['ship', 'astronaut']) {
  const doc = await io.read(
    path.join(here, `../public/models/cockpit/${m}.glb`)
  )
  await doc.transform(dequantize())
  for (const e of doc.getRoot().listExtensionsUsed())
    if (e instanceof EXTMeshoptCompression || e instanceof KHRMeshQuantization)
      e.dispose()
  await io.write(out('models', `${m}.glb`), doc)
}
