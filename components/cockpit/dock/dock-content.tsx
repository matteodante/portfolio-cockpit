import AboutSection from '@/components/cockpit/dock/sections/about'
import ContactSection from '@/components/cockpit/dock/sections/contact'
import ExperienceSection from '@/components/cockpit/dock/sections/experience'
import ProjectsSection from '@/components/cockpit/dock/sections/projects'
import SkillsSection from '@/components/cockpit/dock/sections/skills'
import type { CockpitSection } from '@/lib/data/cockpit-sections'

export default function DockContent({
  section,
  onExit,
}: {
  section: CockpitSection
  onExit: (() => void) | undefined
}) {
  switch (section.id) {
    case 'about':
      return <AboutSection />
    case 'experience':
      return <ExperienceSection />
    case 'projects':
      return <ProjectsSection />
    case 'skills':
      return <SkillsSection />
    case 'contact':
      return <ContactSection onExit={onExit} />
    case 'comm':
      return null
  }
}
