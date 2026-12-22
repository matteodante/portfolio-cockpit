import {
  CLAUDE_LOCAL_DOCS_REPO_URL,
  DRONECLEAN_URL,
  FILO_REPO_URL,
  GITHUB_URL,
  GYMTREE_APP_STORE_URL,
  GYMTREE_APP_STORE_URL_IT,
  MAESTRO_APP_STORE_URL,
  MAESTRO_APP_STORE_URL_IT,
  PORTFOLIO_REPO_URL,
  PORTICO_DEMO_URL,
  PORTICO_REPO_URL,
  VIDEO_EDITOR_REPO_URL,
} from '@/lib/constants/contact'
import type { Locale } from '@/lib/i18n/config'

export function featuredProjects(locale: Locale) {
  return [
    {
      id: 'droneclean',
      name: 'DroneClean Studio',
      cover: 'droneclean',
      article: 'droneclean-shadow-removal',
      href: DRONECLEAN_URL,
      action: 'site',
    },
    {
      id: 'video_editor',
      name: 'Video Editor',
      cover: 'video-editor',
      article: 'building-a-video-editor',
      href: VIDEO_EDITOR_REPO_URL,
      action: 'code',
    },
    {
      id: 'portico',
      name: 'Portico',
      cover: 'portico-direct3d9-webgl2',
      article: 'portico-direct3d9-webgl2',
      href: PORTICO_DEMO_URL,
      action: 'demo',
      source: PORTICO_REPO_URL,
    },
    {
      id: 'portfolio_cockpit',
      name: 'Portfolio Cockpit',
      cover: 'portfolio-cockpit',
      article: 'portfolio-cockpit-playable-cv',
      href: '#play',
      action: 'play',
      source: PORTFOLIO_REPO_URL,
    },
    {
      id: 'filo',
      name: 'Filo',
      cover: 'filo-memory',
      article: 'filo-memory',
      href: FILO_REPO_URL,
      action: 'code',
    },
    {
      id: 'miniform',
      name: 'Miniform',
      cover: 'miniform',
      article: 'miniform-self-hosted-form-inbox',
      href: `${GITHUB_URL}/miniform`,
      action: 'code',
    },
    {
      id: 'maestro',
      name: 'Maestro',
      cover: 'maestro',
      article: 'maestro-learning-goals-and-practice',
      href: locale === 'it' ? MAESTRO_APP_STORE_URL_IT : MAESTRO_APP_STORE_URL,
      action: 'store',
    },
    {
      id: 'gymtree',
      name: 'GymTree',
      cover: 'gymtree',
      article: 'gymtree-workout-and-coaching',
      href: locale === 'it' ? GYMTREE_APP_STORE_URL_IT : GYMTREE_APP_STORE_URL,
      action: 'store',
    },
  ] as const
}

export const toolsAndExperiments = [
  {
    id: 'claude_local_docs',
    name: 'claude-local-docs',
    href: CLAUDE_LOCAL_DOCS_REPO_URL,
  },
  { id: 'mz_cli', name: 'mz-cli', href: `${GITHUB_URL}/mz-cli` },
  { id: 'skills', name: 'Skills', href: `${GITHUB_URL}/skills` },
  { id: 'experiments', name: 'Experiments', href: `${GITHUB_URL}/experiments` },
  {
    id: 'moto_stupid_gp',
    name: 'Moto Stupid GP',
    href: `${GITHUB_URL}/moto-stupid-gp`,
  },
] as const
