import * as THREE from 'three/webgpu'

// Canvas-rendered label floating above each planet.
const LABEL_CANVAS_W = 512
const LABEL_CANVAS_H = 128

export function buildLabelTexture(label: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = LABEL_CANVAS_W
  canvas.height = LABEL_CANVAS_H
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.clearRect(0, 0, LABEL_CANVAS_W, LABEL_CANVAS_H)
    ctx.font = '700 40px "Unbounded", "Space Grotesk", sans-serif'
    ctx.fillStyle = '#f2ede3'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(
      label.toUpperCase(),
      LABEL_CANVAS_W / 2,
      LABEL_CANVAS_H / 2,
      LABEL_CANVAS_W - 12
    )
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}
