import { expect, test } from 'bun:test'
import { existsSync } from 'node:fs'
import { makeT } from '@/components/landing/i18n'
import { getArticles } from '@/lib/blog/source'
import { featuredProjects, toolsAndExperiments } from '@/lib/data/home-projects'

test('homepage project links have published articles, local artwork and bilingual copy', async () => {
  const articles = new Set((await getArticles()).map((article) => article.slug))
  for (const locale of ['it', 'en'] as const) {
    const t = makeT(locale)
    const projects = [...featuredProjects(locale), ...toolsAndExperiments]
    expect(new Set(projects.map((item) => item.id)).size).toBe(projects.length)
    for (const item of projects) {
      const key = `home.projects.${item.id}`
      expect(t(key)).not.toBe(key)
      if ('article' in item) {
        expect(articles.has(item.article)).toBe(true)
        expect(existsSync(`public/blog/images/${item.cover}.jpg`)).toBe(true)
        const label = `home.projects.${item.action}`
        expect(t(label)).not.toBe(label)
      }
    }
  }
})
