import DockIcon from '@/components/cockpit/dock/dock-icon'
import { useT } from '@/lib/i18n'

const skills = [
  ['1', 'ai'],
  ['2', 'code'],
  ['3', 'mobile'],
  ['4', 'cube'],
  ['5', 'data'],
  ['6', 'quality'],
] as const

export default function SkillsSection() {
  const t = useT()
  return (
    <div className="dock-skills">
      {skills.map(([key, icon]) => {
        const text = t(`skills.${key}`)
        const separator = text.indexOf(':')
        return (
          <details key={key} open={key === '1'}>
            <summary>
              <DockIcon name={icon} size={22} />
              <span>
                <strong>
                  {separator > 0 ? text.slice(0, separator) : text}
                </strong>
                <span>{t(`cockpit.dock.skill.${key}`)}</span>
              </span>
              <DockIcon name="plus" size={20} />
            </summary>
            {separator > 0 && <p>{text.slice(separator + 1).trim()}</p>}
          </details>
        )
      })}
    </div>
  )
}
