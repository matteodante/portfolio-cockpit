import { expect, test } from 'bun:test'
import { NextRequest } from 'next/server'
import { proxy } from '@/proxy'

function visit(path: string, language = 'en') {
  return proxy(
    new NextRequest(`https://example.com${path}`, {
      headers: { 'accept-language': language },
    })
  )
}

test('old localized game URLs lead to the play controls in the same language', () => {
  for (const locale of ['it', 'en']) {
    const response = visit(`/${locale}/cockpit`)
    expect(response?.status).toBe(308)
    expect(response?.headers.get('location')).toBe(
      `https://example.com/${locale}#play`
    )
    expect(visit(`/${locale}`)).toBeUndefined()
  }
})

test('the unlocalized cockpit keeps language negotiation and drops the query', () => {
  const response = visit('/cockpit?source=old', 'it-IT,it;q=0.9,en;q=0.8')
  expect(response?.status).toBe(307)
  expect(response?.headers.get('location')).toBe('https://example.com/it#play')
  expect(visit('/en/cockpit/unknown')).toBeUndefined()
})
