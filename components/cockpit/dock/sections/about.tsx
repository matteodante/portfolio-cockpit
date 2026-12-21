import { useT } from '@/lib/i18n'

export default function AboutSection() {
  const t = useT()
  return (
    <div className="dock-about">
      <p className="dock-lead">{t('about.bio')}</p>
      <section>
        <h3>{t('about.education.title')}</h3>
        <ul className="dock-studies">
          {(['about.education.1', 'about.education.2'] as const).map((key) => {
            const text = t(key)
            const years = text.match(/\((?<years>\d{4}.+?\d{4})\)$/)
            return (
              <li key={key}>
                <span>{years ? text.slice(0, years.index) : text}</span>
                {years && (
                  <span className="dock-year">{years.groups?.years}</span>
                )}
              </li>
            )
          })}
        </ul>
      </section>
      <section>
        <h3>{t('about.learning.title')}</h3>
        <ul className="dock-learning">
          {(
            [
              'about.learning.1',
              'about.learning.2',
              'about.learning.3',
              'about.learning.4',
            ] as const
          ).map((key) => {
            const [topic, provider] = t(key).split(' — ')
            return (
              <li key={key}>
                {topic}
                {provider && <span>{provider}</span>}
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}
