export type FlightModel = 'astronaut' | 'ship'

// Keep this module independent of Three.js. WebKit can fetch a preload link
// and the loader's request separately. Share the actual GLB bytes instead.
const downloads = new Map<FlightModel, Promise<ArrayBuffer | null>>()

export function downloadModel(model: FlightModel) {
  const pending = downloads.get(model)
  if (pending) return pending
  const request = fetch(`/models/cockpit/${model}.glb`, {
    signal: AbortSignal.timeout(30_000),
  })
    .then((response) => (response.ok ? response.arrayBuffer() : null))
    // Play can start the download before the renderer is listening.
    .catch(() => null)
  downloads.set(model, request)
  // An abandoned prefetch may fail after a new scene has started a retry.
  void request.then((bytes) => {
    if (bytes === null && downloads.get(model) === request) {
      downloads.delete(model)
    }
  })
  return request
}

export function resetDownloads() {
  downloads.clear()
}
