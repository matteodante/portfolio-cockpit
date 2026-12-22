import Image from 'next/image'
import Link from 'next/link'
import DockIcon from '@/components/cockpit/dock/dock-icon'
import {
  CLAUDE_LOCAL_DOCS_REPO_URL,
  DRONECLEAN_URL,
  FILO_REPO_URL,
  GYMTREE_APP_STORE_URL,
  GYMTREE_APP_STORE_URL_IT,
  MAESTRO_APP_STORE_URL,
  MAESTRO_APP_STORE_URL_IT,
  PORTFOLIO_REPO_URL,
  PORTICO_REPO_URL,
  VIDEO_EDITOR_REPO_URL,
} from '@/lib/constants/contact'
import { useI18n } from '@/lib/i18n'

const projects = [
  { id: 'droneclean', href: DRONECLEAN_URL, art: 'droneclean' },
  {
    id: 'maestro',
    href: MAESTRO_APP_STORE_URL,
    it: MAESTRO_APP_STORE_URL_IT,
    art: 'maestro',
  },
  {
    id: 'gymtree',
    href: GYMTREE_APP_STORE_URL,
    it: GYMTREE_APP_STORE_URL_IT,
    art: 'gymtree',
  },
  {
    id: 'portfolio',
    href: PORTFOLIO_REPO_URL,
    art: 'portfolio-cockpit-desktop',
  },
  { id: 'videoEditor', href: VIDEO_EDITOR_REPO_URL, art: 'video-editor' },
  { id: 'portico', href: PORTICO_REPO_URL, art: 'portico-direct3d9-webgl2' },
  { id: 'filo', href: FILO_REPO_URL, art: 'filo-memory' },
  { id: 'claudeLocalDocs', href: CLAUDE_LOCAL_DOCS_REPO_URL },
] as const

export default function ProjectsSection() {
  const { t, locale } = useI18n()
  return (
    <ul className="dock-projects">
      {projects.map((project) => {
        const { id, href } = project
        return (
          <li key={id}>
            <Link
              href={locale === 'it' && 'it' in project ? project.it : href}
              target="_blank"
              rel="noopener noreferrer"
              prefetch={false}
            >
              <span className="dock-thumb">
                {'art' in project ? (
                  <Image
                    src={`/blog/images/${project.art}.jpg`}
                    fill
                    alt=""
                    unoptimized
                  />
                ) : (
                  <DockIcon name="code" size={32} />
                )}
              </span>
              <div>
                <h3>{t(`projects.${id}.title`)}</h3>
                <p>{t(`projects.${id}.desc`)}</p>
                <span className="dock-outgoing">
                  {t(`projects.${id}.link`)} <DockIcon name="arrow" size={16} />
                </span>
              </div>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
