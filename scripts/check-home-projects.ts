import { GITHUB_USER } from '@/lib/constants/contact'
import { featuredProjects, toolsAndExperiments } from '@/lib/data/home-projects'

// Explicit maintenance check only. No credentials, writes or runtime GitHub dependency.
async function read(url: string, accept = 'application/vnd.github+json') {
  const response = await fetch(url, {
    headers: { Accept: accept },
    signal: AbortSignal.timeout(15000),
  })
  if (!response.ok)
    throw new Error(`GitHub returned ${response.status} for ${url}`)
  return response
}

const profile = await read(
  `https://api.github.com/repos/${GITHUB_USER}/${GITHUB_USER}/readme`,
  'application/vnd.github.raw+json'
)
const selected = (await profile.text())
  .split(/^## Selected work\s*$/m)[1]
  ?.split(/^## /m)[0]
const links = [
  ...(selected ?? '').matchAll(/^- \[[^\]]+\]\((?<url>https:\/\/[^)]+)\)/gm),
].map((match) => match.groups?.url)
if (!links.length)
  throw new Error('No Selected work links found in the profile README')

const projects = [...featuredProjects('en'), ...toolsAndExperiments]
const homepage = new Set<string>(
  projects.flatMap((project) =>
    'source' in project ? [project.href, project.source] : [project.href]
  )
)
const missing = new Set(links.filter((link) => link && !homepage.has(link)))

for (let page = 1; ; page++) {
  const response = await read(
    `https://api.github.com/users/${GITHUB_USER}/repos?type=owner&per_page=100&page=${page}`
  )
  const repos: { name: string; fork: boolean; html_url: string }[] =
    await response.json()
  for (const repo of repos) {
    if (!repo.fork && repo.name !== GITHUB_USER && !homepage.has(repo.html_url))
      missing.add(repo.html_url)
  }
  if (repos.length < 100) break
}

if (missing.size) {
  console.error(
    'Review these public links missing from the homepage:',
    ...missing
  )
  process.exitCode = 1
} else {
  console.log(
    `All public original repos and ${links.length} Selected work links are represented across ${projects.length} projects.`
  )
}
