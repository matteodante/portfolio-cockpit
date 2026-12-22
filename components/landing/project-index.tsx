import Image from 'next/image'
import Link from 'next/link'
import { makeT } from '@/components/landing/i18n'
import { featuredProjects, toolsAndExperiments } from '@/lib/data/home-projects'
import type { Locale } from '@/lib/i18n/config'

function Outbound() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path d="M5 19 19 5M6 5h13v13" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  )
}

export default function ProjectIndex({ locale }: { locale: Locale }) {
  const t = makeT(locale)
  const projects = featuredProjects(locale)
  return (
    <div className="project-index">
      <div
        className="project-log"
        style={{ gridTemplateRows: `repeat(${projects.length}, auto)` }}
      >
        {projects.map((project, index) => {
          const { id, name, cover, article, href, action } = project
          return (
            <article key={id} className="project-entry">
              <div className="project-plate" aria-hidden="true">
                <div className="project-window">
                  <Image
                    src={`/blog/images/${cover}.jpg`}
                    alt=""
                    fill
                    sizes="(max-width: 899px) 90vw, (min-width: 1620px) 745px, 46vw"
                    quality={90}
                  />
                </div>
                <div className="project-readout">
                  <span>{name}</span>
                  <span>
                    {String(index + 1).padStart(2, '0')} /{' '}
                    {String(projects.length).padStart(2, '0')}
                  </span>
                </div>
              </div>
              <div className="project-info">
                <h3>{name}</h3>
                <p>{t(`home.projects.${id}`)}</p>
                <div className="project-actions">
                  <Link
                    href={href}
                    prefetch={false}
                    aria-label={`${t(`home.projects.${action}`)} · ${name}`}
                    data-track="project_opened"
                    data-placement="home_work"
                    data-project={id}
                  >
                    {t(`home.projects.${action}`)}
                    <Outbound />
                  </Link>
                  {'source' in project && (
                    <Link
                      href={project.source}
                      aria-label={`GitHub · ${name}`}
                      data-track="project_opened"
                      data-placement="home_work"
                      data-project={id}
                    >
                      GitHub
                      <Outbound />
                    </Link>
                  )}
                  <Link
                    href={`/en/blog/${article}`}
                    prefetch={false}
                    hrefLang="en"
                    aria-label={`${t('home.projects.article')} · ${name}`}
                  >
                    {t('home.projects.article')}
                  </Link>
                </div>
              </div>
            </article>
          )
        })}
      </div>
      <section
        className="project-directory"
        aria-labelledby="directory-heading"
      >
        <h3 id="directory-heading">
          {t('home.projects.more')}
          <span className="name-period">.</span>
        </h3>
        <ul>
          {toolsAndExperiments.map(({ id, name, href }) => (
            <li key={id}>
              <Link
                href={href}
                data-track="project_opened"
                data-placement="home_work"
                data-project={id}
              >
                <strong>{name}</strong>
                <span>{t(`home.projects.${id}`)}</span>
                <Outbound />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
