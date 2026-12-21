import { afterEach, expect, spyOn, test } from 'bun:test'
import {
  downloadModel,
  resetDownloads,
} from '@/components/cockpit/scene/player/model-download'

afterEach(resetDownloads)

test('standby and play share one model request, including after it resolves', async () => {
  const request = spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(new Uint8Array([1, 2, 3]))
  )
  try {
    const warm = downloadModel('astronaut')
    expect(downloadModel('astronaut')).toBe(warm)
    const bytes = await warm
    expect(bytes?.byteLength).toBe(3)
    expect(await downloadModel('astronaut')).toBe(bytes)
    expect(request).toHaveBeenCalledTimes(1)
  } finally {
    request.mockRestore()
  }
})

test('a failed prefetch is retried even when the scene never mounted', async () => {
  const request = spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(new Response(new Uint8Array([1])))
  try {
    expect(await downloadModel('ship')).toBeNull()
    expect((await downloadModel('ship'))?.byteLength).toBe(1)
    expect(request).toHaveBeenCalledTimes(2)
  } finally {
    request.mockRestore()
  }
})

test('a stale network failure cannot evict a new request for the same model', async () => {
  const request = spyOn(globalThis, 'fetch')
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(new Response(new Uint8Array([1])))
  try {
    const stale = downloadModel('astronaut')
    resetDownloads()
    const retry = downloadModel('astronaut')
    expect(await stale).toBeNull()
    expect(downloadModel('astronaut')).toBe(retry)
    expect((await retry)?.byteLength).toBe(1)
    expect(request).toHaveBeenCalledTimes(2)
  } finally {
    request.mockRestore()
  }
})
