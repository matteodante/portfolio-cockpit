'use client'

import { useId, useLayoutEffect, useRef } from 'react'
import DockContent from '@/components/cockpit/dock/dock-content'
import DockCover from '@/components/cockpit/dock/dock-cover'
import DockIcon from '@/components/cockpit/dock/dock-icon'
import CommChat from '@/components/cockpit/dock/sections/comm-chat'
import type { CockpitSection } from '@/lib/data/cockpit-sections'
import { type TranslationKey, useT } from '@/lib/i18n'
import type { Locale } from '@/lib/i18n/config'
import '@/components/cockpit/dock/dock.css'

type Props = {
  section: CockpitSection
  sections: readonly CockpitSection[]
  onNavigate: (section: CockpitSection) => void
  onClose: () => void
  onExit: (() => void) | undefined
  locale: Locale
}

export default function DockOverlay({
  section,
  sections,
  onNavigate,
  onClose,
  onExit,
  locale,
}: Props) {
  const t = useT()
  const titleId = useId()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const viewRef = useRef<HTMLDivElement>(null)
  const current = sections.findIndex((entry) => entry.id === section.id)
  const chat = section.id === 'comm'
  const name = (entry: CockpitSection) =>
    t(`cockpit.dock.nav.${entry.id}` as TranslationKey)

  useLayoutEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (!dialog.open) dialog.showModal()
    closeRef.current?.focus({ preventScroll: true })
    return () => dialog.close()
  }, [])

  useLayoutEffect(() => {
    viewRef.current?.scrollTo(0, 0)
    // The soft keyboard can cover the bottom of a 100dvh dialog.
    const viewport = window.visualViewport
    const dialog = dialogRef.current
    if (!(section.id === 'comm' && viewport && dialog)) return
    const fit = () => {
      dialog.style.setProperty('--dock-height', `${viewport.height}px`)
      dialog.style.setProperty('--dock-top', `${viewport.offsetTop}px`)
    }
    fit()
    viewport.addEventListener('resize', fit)
    viewport.addEventListener('scroll', fit)
    return () => {
      viewport.removeEventListener('resize', fit)
      viewport.removeEventListener('scroll', fit)
      dialog.style.removeProperty('--dock-height')
      dialog.style.removeProperty('--dock-top')
    }
  }, [section])

  function navigate(index: number) {
    const target = sections[(index + sections.length) % sections.length]
    if (target) onNavigate(target)
  }

  return (
    <dialog
      className="cv-dock"
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      <div className="dock-dismiss" aria-hidden="true" onClick={onClose} />
      <div className="dock-frame" data-destination={section.id}>
        <header className="dock-bar">
          <nav className="dock-nav" aria-label={t('cockpit.dock.navigate')}>
            {sections.map((entry) => (
              <button
                type="button"
                key={entry.id}
                onClick={() => onNavigate(entry)}
                aria-current={section.id === entry.id ? 'page' : undefined}
              >
                {name(entry)}
              </button>
            ))}
          </nav>
          <div className="dock-switch">
            <button
              type="button"
              aria-label={t('cockpit.dock.previous')}
              onClick={() => navigate(current - 1)}
            >
              <DockIcon name="back" />
            </button>
            <div className="dock-select">
              <select
                aria-label={t('cockpit.dock.navigate')}
                value={current}
                onChange={(e) => navigate(Number(e.target.value))}
              >
                {sections.map((entry, i) => (
                  <option key={entry.id} value={i}>
                    {name(entry)}
                  </option>
                ))}
              </select>
              <DockIcon name="down" size={14} />
            </div>
            <button
              type="button"
              aria-label={t('cockpit.dock.next')}
              onClick={() => navigate(current + 1)}
            >
              <DockIcon name="next" />
            </button>
          </div>
          <button
            type="button"
            ref={closeRef}
            className="dock-close"
            onClick={onClose}
            aria-label={t('cockpit.mobile.backToGame')}
            aria-keyshortcuts="Escape"
          >
            <span>{t('cockpit.mobile.backToGame')}</span>
            <DockIcon name="close" size={20} />
          </button>
        </header>
        <div className="dock-view" ref={viewRef}>
          <DockCover key={section.id} section={section} titleId={titleId} />
          {!chat && (
            <section
              key={`reader-${section.id}`}
              className="dock-reader"
              aria-labelledby={titleId}
              // biome-ignore lint/a11y/noNoninteractiveTabindex: keyboard scrolling in the independent reading pane
              tabIndex={0}
            >
              <DockContent section={section} onExit={onExit} />
            </section>
          )}
          {/* Preserve the conversation and the draft while browsing this dock. */}
          <div className="dock-radio" hidden={!chat}>
            <CommChat locale={locale} />
          </div>
        </div>
      </div>
    </dialog>
  )
}
