import Link from 'next/link'
import CvAccess from '@/components/cockpit/chrome/cv-access'
import DockIcon from '@/components/cockpit/dock/dock-icon'
import { EMAIL_HREF } from '@/lib/constants/contact'
import { useI18n } from '@/lib/i18n'

const jobs = ['03', '04', '02', '01'] as const

export default function ExperienceSection() {
  const { t, unlocked } = useI18n()
  return (
    <div className="dock-career">
      <ol>
        {jobs.map((id) => {
          const team = t(`experience.${id}.context.team.value`)
          const stack = t(`experience.${id}.context.stack.value`)
          return (
            <li key={id}>
              <div className="dock-job">
                <h3>{t(`experience.${id}.context.company.value`)}</h3>
                <span>{t(`experience.${id}.context.period.value`)}</span>
              </div>
              <p>{t(`experience.${id}.context.role.value`)}</p>
              <p className="dock-industry">
                {t(`cockpit.dock.industry.${id}`)} ·{' '}
                {t(`experience.${id}.context.location.value`)}
              </p>
              {unlocked && (
                <div className="dock-responsibilities">
                  {team && team !== '—' && (
                    <p>
                      <strong>{t('experience.context.team')}</strong> {team}
                    </p>
                  )}
                  {stack && stack !== '—' && (
                    <p>
                      <strong>{t('experience.context.stack')}</strong> {stack}
                    </p>
                  )}
                  <ul>
                    {([1, 2, 3, 4] as const).map((n) => {
                      const text = t(`experience.${id}.ownership.${n}`).trim()
                      if (!text || text.startsWith('🔒')) return null
                      return <li key={n}>{text.replaceAll('**', '')}</li>
                    })}
                  </ul>
                </div>
              )}
            </li>
          )
        })}
      </ol>
      {!unlocked && (
        <div className="dock-access">
          <p>
            {t('cockpit.dock.access')}{' '}
            <Link href={EMAIL_HREF}>{t('cockpit.dock.request')}</Link>
          </p>
          <details>
            <summary>
              <DockIcon name="lock" size={16} />
              {t('cockpit.dock.haveCode')}
              <DockIcon name="down" size={16} />
            </summary>
            <CvAccess />
          </details>
        </div>
      )}
    </div>
  )
}
