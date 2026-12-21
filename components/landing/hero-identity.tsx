'use client'

import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'
import { createHeroInteraction } from '@/components/landing/hero-interaction'
import { PERSON_IMAGE_PATH } from '@/lib/constants/site'

const ASTRONAUT = '/landing-v2/identity/astronaut.webp'
const MATTEO = PERSON_IMAGE_PATH

export default function HeroIdentity() {
  const [visible, setVisible] = useState(false)
  const hostRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  // Native lazy loading fetches both photos from a viewport away. Leave
  // that bandwidth to Play until the visitor starts exploring the page.
  useEffect(() => {
    const reveal = () => setVisible(true)
    if (window.scrollY > 0) return reveal()
    window.addEventListener('scroll', reveal, { once: true, passive: true })
    return () => window.removeEventListener('scroll', reveal)
  }, [])

  useEffect(() => {
    if (!visible) return
    const host = hostRef.current
    const canvas = canvasRef.current
    if (!(host && canvas)) return
    return createHeroInteraction(host, canvas, [ASTRONAUT, MATTEO])
  }, [visible])

  const artwork = (
    <>
      <div className="hero-landscape">
        <Image
          src="/landing-v2/lunar-world.webp"
          alt=""
          fill
          quality={90}
          sizes="100vw"
        />
      </div>
      <div ref={hostRef} className="hero-identity" aria-hidden="true">
        <Image src={ASTRONAUT} alt="" fill unoptimized />
        <canvas ref={canvasRef} />
      </div>
    </>
  )
  return visible ? artwork : <noscript>{artwork}</noscript>
}
