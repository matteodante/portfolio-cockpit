---
name: Portfolio Cockpit
description: One stellar identity for Matteo Dante’s client landing and playable cockpit
colors:
  thruster-orange: '#ff6b35'
  deep-space: '#05060a'
  ivory-suit: '#f2ede3'
  panel-light: '#14161c'
  hud-green: '#6aff9e'
  hud-amber: '#ffb347'
  hud-red: '#ff5252'
  hud-blue: '#00d9ff'
  thruster-orange-hover: '#ff8458'
  thruster-orange-disabled: '#d77845'
  muted-text: '#a7a5a1'
  frame-line: '#f2ede333'
  panel: '#0c0d11'
  booking-surface: '#101010'
typography:
  display:
    fontFamily: var(--font-unbounded), Unbounded, sans-serif
    fontSize: clamp(62px, 7.2vw, 96px)
    fontWeight: 900
    lineHeight: 1.1
    letterSpacing: 0.005em
  headline:
    fontFamily: var(--font-unbounded), Unbounded, sans-serif
    fontSize: clamp(27px, 3vw, 42px)
    fontWeight: 400
    lineHeight: 1.3
  services-heading:
    fontFamily: var(--font-unbounded), Unbounded, sans-serif
    fontSize: clamp(32px, 3vw, 60px)
    fontWeight: 400
  services-heading-mobile:
    fontFamily: var(--font-unbounded), Unbounded, sans-serif
    fontSize: clamp(28px, 7.2vw, 42px)
    fontWeight: 400
  gallery-heading:
    fontFamily: var(--font-unbounded), Unbounded, sans-serif
    fontSize: clamp(36px, 4vw, 72px)
    fontWeight: 400
  gallery-heading-mobile:
    fontFamily: var(--font-unbounded), Unbounded, sans-serif
    fontSize: clamp(32px, 9vw, 46px)
    fontWeight: 400
  website-project-heading:
    fontFamily: var(--font-unbounded), Unbounded, sans-serif
    fontSize: clamp(30px, 2.3vw, 48px)
    fontWeight: 400
  app-project-heading:
    fontFamily: var(--font-unbounded), Unbounded, sans-serif
    fontSize: clamp(28px, 2.2vw, 40px)
    fontWeight: 400
  contact-display:
    fontFamily: var(--font-unbounded), Unbounded, sans-serif
    fontSize: clamp(44px, 5.5vw, 96px)
    fontWeight: 900
  title:
    fontFamily: var(--font-body), Space Grotesk, sans-serif
    fontSize: 20px
    fontWeight: 500
  lead:
    fontFamily: var(--font-body), Space Grotesk, sans-serif
    fontSize: 18px
    fontWeight: 400
    lineHeight: 1.65
  body-copy:
    fontFamily: var(--font-body), Space Grotesk, sans-serif
    fontSize: 15px
    fontWeight: 400
    lineHeight: 1.65
  body-copy-mobile:
    fontFamily: var(--font-body), Space Grotesk, sans-serif
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.65
  body:
    fontFamily: var(--font-body), Space Grotesk, sans-serif
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: var(--font-body), Space Grotesk, sans-serif
    fontSize: 12px
    fontWeight: 400
  instrument:
    fontFamily: var(--font-jetbrains-mono), JetBrains Mono, monospace
rounded:
  none: 0px
  control: 2px
  screenshot: 4px
  circle: 50%
spacing:
  xs: 8px
  sm: 12px
  md: 16px
  lg: 24px
  xl: 32px
components:
  button-primary:
    backgroundColor: '{colors.thruster-orange}'
    textColor: '{colors.deep-space}'
    rounded: '{rounded.control}'
    padding: 14px 24px
  button-primary-hover:
    backgroundColor: '{colors.thruster-orange-hover}'
    textColor: '{colors.deep-space}'
  brand-button-primary-disabled:
    backgroundColor: '{colors.thruster-orange-disabled}'
    textColor: '{colors.deep-space}'
  button-nav:
    backgroundColor: '{colors.thruster-orange}'
    textColor: '{colors.deep-space}'
    rounded: '{rounded.control}'
    padding: 10px 16px
  link-text:
    textColor: '{colors.ivory-suit}'
    padding: 12px 0
  hero-play:
    backgroundColor: '{colors.panel-light}'
    textColor: '{colors.ivory-suit}'
    rounded: '{rounded.control}'
    padding: 14px 22px
  service-card:
    backgroundColor: '{colors.panel}'
    rounded: '{rounded.control}'
    padding: 28px
  service-booking:
    backgroundColor: '{colors.panel-light}'
    textColor: '{colors.ivory-suit}'
    rounded: '{rounded.control}'
    padding: 12px 16px
  booking-dialog:
    backgroundColor: '{colors.booking-surface}'
    textColor: '{colors.ivory-suit}'
    rounded: '{rounded.control}'
    padding: 0px
  brand-avatar:
    rounded: '{rounded.circle}'
    width: 36px
    height: 36px
  project-frame:
    backgroundColor: '{colors.panel}'
    rounded: '{rounded.none}'
    padding: 30px 30px 0
  brand-button-primary:
    backgroundColor: '{colors.thruster-orange}'
    textColor: '{colors.deep-space}'
    rounded: '{rounded.control}'
    padding: 12px 24px
  brand-button-secondary:
    backgroundColor: transparent
    textColor: '{colors.ivory-suit}'
    rounded: '{rounded.control}'
    padding: 12px 24px
  access-input:
    backgroundColor: '{colors.panel}'
    textColor: '{colors.ivory-suit}'
    rounded: '{rounded.control}'
    padding: 10px 12px
---

# Design System: Portfolio Cockpit

<!-- impeccable:design-map -->
Name: Portfolio Cockpit
Colors: primary: thruster-orange #ff6b35; tertiary: hud-green #6aff9e; neutral: deep-space #05060a; primary: thruster-orange-hover #ff8458; primary: thruster-orange-disabled #d77845 (+9 more in the sidecar)
Fonts: var(--font-unbounded) (display, headline, services-heading, services-heading-mobile, gallery-heading, gallery-heading-mobile, website-project-heading, app-project-heading, contact-display); var(--font-body) (title, lead, body-copy, body-copy-mobile, body, label); var(--...
Type sizes: display clamp(62px, 7.2vw, 96px), headline clamp(27px, 3vw, 42px), services-heading clamp(32px, 3vw, 60px), services-heading-mobile clamp(28px, 7.2vw, 42px) (+11 more in the frontmatter)
Spacing: xs 8px, sm 12px, md 16px, lg 24px, xl 32px
Radius: none 0px, control 2px, screenshot 4px, circle 50%
North Star: "A Personal Introduction Suspended in Space"
Rules:
- The Shared Identity Rule. Use the same palette, display/body roles and
- The Type Roles Rule. Use Unbounded for interface titles, Space Grotesk
- The Flat Controls Rule. Use fill, hairline borders and clear state
- The Optional Motion Rule. Readable content and usable navigation are
Don't:
- Don't restore the orbit brand symbol, service-row icons or raw GLB
- Don't restore the separate Orbitron/Rajdhani interface font system or
- Don't turn HUD signal colors into general marketing accents or
- Don't make reading or contact depend on animation, JavaScript or
- Don't confuse a booking-link click with a completed appointment or
Do:
- Do share Unbounded interface titles, Space Grotesk reading/actions
- Do use thin frames, flat controls and small control corners across
- Do preserve keyboard focus, native anchors, readable content and
- Do preserve the toy character across the existing cockpit model and
- Do use the owner-approved smiling portrait and its matching avatar
- Do retain official logo provenance, relationship captions and complete
- Do keep clean settled photographs and the composed astronaut fallback;
Components (22): Buttons, Service booking dialog, Commercial FAQ, Optional analytics choice, Relationship logos, Navigation, Social sharing cards, Landing Booking Control, Hero Play Link, Landing Section Menu, Landing Outlined Name, Access Field, Shared Language Navigation, Dock Panel, Cockpit Home Avatar, Service Card, Booking Dialog Shell (+5 more in DESIGN.md)
Map: docs/design/hero-ui-glitch.md
Map: docs/design/identity-glitch.md
Map: public/landing-v2/piuudito/
Map: docs/design/cockpit-visual-upgrade-validation.md
Map: docs/seo/measurement-plan.md
Map: docs/design/brand-wall.md
Map: public/landing-v2/identity/astronaut.webp
Map: public/landing-v2/identity/matteo-polo-v1.webp
Full: .impeccable/design-full.md (read a section when you need its detail)
