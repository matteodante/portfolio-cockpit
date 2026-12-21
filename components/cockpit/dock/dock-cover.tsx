import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import DockIcon from '@/components/cockpit/dock/dock-icon'
import {
  cvDownloadFilename,
  cvPdfPath,
  PERSON_IMAGE_PATH,
} from '@/lib/constants/site'
import type { CockpitSection } from '@/lib/data/cockpit-sections'
import { type TranslationKey, useI18n } from '@/lib/i18n'

const covers = {
  about: PERSON_IMAGE_PATH,
  projects: '/landing-v2/work-video/launch-poster.jpg',
  skills: '/landing-v2/work-video/saturn-poster.jpg',
  contact: '/landing-v2/lunar-world.webp',
  comm: '/landing-v2/identity/astronaut.webp',
}

function Aircraft() {
  const { t } = useI18n()
  const ref = useRef<HTMLVideoElement>(null)
  const [playing, setPlaying] = useState(false)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const video = ref.current
    if (!video) return
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const pause = () => video.pause()
    if (!motion.matches) void video.play().catch(() => setPlaying(false))
    motion.addEventListener('change', pause)
    return () => {
      motion.removeEventListener('change', pause)
      pause()
    }
  }, [])
  if (failed) return null
  return (
    <>
      <video
        className="dock-art"
        ref={ref}
        muted
        playsInline
        loop
        preload="metadata"
        src="/videos/jet-1.mp4#t=0.1"
        onPlaying={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onError={() => setFailed(true)}
      >
        <track kind="captions" />
      </video>
      <button
        className="dock-film"
        type="button"
        aria-label={t(playing ? 'cockpit.dock.pause' : 'cockpit.dock.play')}
        onClick={() => {
          const video = ref.current
          if (!video) return
          if (video.paused) void video.play().catch(() => setPlaying(false))
          else video.pause()
        }}
      >
        <DockIcon name={playing ? 'pause' : 'play'} />
      </button>
    </>
  )
}

function CvLink({ secondary }: { secondary: boolean }) {
  const { locale, unlocked, t } = useI18n()
  return (
    <Link
      className="brand-button dock-cv"
      data-variant={secondary ? 'secondary' : undefined}
      href={cvPdfPath(locale, unlocked) as `/${string}`}
      prefetch={false}
      download
      onClick={(event) => {
        event.currentTarget.download = cvDownloadFilename()
      }}
    >
      {t('cockpit.mobile.downloadCv')}
      <DockIcon name="download" />
    </Link>
  )
}

export default function DockCover({
  section,
  titleId,
}: {
  section: CockpitSection
  titleId: string
}) {
  const { t } = useI18n()
  const id = section.id
  return (
    <div className="dock-cover">
      {id === 'experience' ? (
        <Aircraft />
      ) : (
        <Image
          className="dock-art"
          src={covers[id]}
          unoptimized
          width={960}
          height={1200}
          alt=""
          loading="eager"
        />
      )}
      <div className="dock-heading">
        <h2 id={titleId}>
          {id === 'about' ? (
            <>
              <span>Matteo</span> Dante
            </>
          ) : (
            t(`${section.i18nKey}.title` as TranslationKey)
          )}
        </h2>
        <p>{t(`${section.i18nKey}.sub` as TranslationKey)}</p>
        {(id === 'about' || id === 'experience' || id === 'contact') && (
          <CvLink secondary={id === 'contact'} />
        )}
      </div>
    </div>
  )
}
