import {
  CAL_BOOKING_URL,
  CLAUDE_LOCAL_DOCS_REPO_URL,
  DRONECLEAN_URL,
  EMAIL,
  GITHUB_URL,
  GYMTREE_APP_STORE_URL,
  LINKEDIN_URL,
  MAESTRO_APP_STORE_URL,
  PORTFOLIO_REPO_URL,
  VIDEO_EDITOR_REPO_URL,
} from '@/lib/constants/contact'
import { BASE_URL, CV_MARKDOWN_PATHS } from '@/lib/constants/site'
import { MARKETING_PAGES } from '@/lib/seo/marketing-pages'

const pageLinks = Object.values(MARKETING_PAGES)
  .flatMap((page) =>
    (['it', 'en'] as const).map(
      (locale) =>
        `- [${page.title[locale]} (${locale.toUpperCase()})](${BASE_URL}${page.paths[locale]}): ${page.description[locale]}`
    )
  )
  .join('\n')

// Public service and project summary only. Never read private CV sources here.
export const LLMS_PUBLIC = `# Matteo Dante

> Freelance software engineer based in Switzerland. Websites, apps, custom software and AI automation for professionals, startups and small businesses in Italy, Ticino and beyond. Work directly with Matteo in Italian or English.

Website development, app/software development and AI automation are quoted on request. Scope and price are agreed with Matteo for each project. The website quote defines pages, content, functionality, revisions and any domain, hosting or ongoing management costs. Remote collaboration is available in Italian and English; larger and international businesses are welcome.

Matteo has over eight years of software engineering experience. Public role summaries include Senior Full-Stack Software Engineer at Pilatus Aircraft, Backend Engineer at DonTouch, Senior Full-Stack Developer at Hexa Credit Care, and Full-Stack Developer at Galileo. These are roles within company teams, not claims that their entire products were freelance client projects.

The detailed CV requires an access code. This file contains public information only; it does not grant access to private CV documents, translations or chat context. Request access directly from Matteo by email or LinkedIn.

## Website and services

- [Homepage — Italiano](${BASE_URL}/it): servizi, progetti realizzati e contatti.
- [Homepage — English](${BASE_URL}/en): services, shipped projects and contact.
${pageLinks}


## Client work — three websites for PiùUDITO

- [PiùUDITO](https://www.piuudito.it/): hearing-care company website.
- [PiùUDITO Group](https://www.piuuditogroup.it/): group website, part of the same client work.
- [Fabio Tomassetti](https://www.fabiotomassetti.it/): website built as part of the same PiùUDITO engagement.

## Personal projects

- [DroneClean Studio](${DRONECLEAN_URL}): free native desktop video editor for drone and FPV footage on macOS and Windows (Rust, wgpu, FFmpeg, Electron), with Gyroflow stabilization, 10-bit color, optical-flow slow motion, GPU vector motion blur, MCP server for AI agents, and optional cloud shadow removal.
- [video-editor](${VIDEO_EDITOR_REPO_URL}): open-source Rust, wgpu, and FFmpeg 10-bit desktop video editor engine, Electron app, and MCP server (AGPL-3.0-or-later / Commercial) behind DroneClean Studio.
- [matteodante.it source](${PORTFOLIO_REPO_URL}): this bilingual website with custom animation and a playable 3D cockpit CV.
- [Cockpit — Italiano](${BASE_URL}/it#play): CV giocabile con profilo pubblico, progetti e assistente AI.
- [Cockpit — English](${BASE_URL}/en#play): playable CV with a public profile, projects and an AI assistant.
- [Maestro: Learn Anything](${MAESTRO_APP_STORE_URL}): personal iOS learning app with AI-assisted lessons, quizzes and tutor chat.
- [GymTree: Workout & AI Coach](${GYMTREE_APP_STORE_URL}): personal fitness app with coaching and AI features.
- [claude-local-docs](${CLAUDE_LOCAL_DOCS_REPO_URL}): open-source documentation search tooling using local indexing and retrieval.
- [Filo](${GITHUB_URL}/filo): experimental local AI journal with encrypted memory for adult self-reflection.
- [Miniform](${GITHUB_URL}/miniform): self-hosted inbox for website forms.
- [mz-cli](${GITHUB_URL}/mz-cli): read Macchina Zero from a terminal or an AI assistant.
- [Skills](${GITHUB_URL}/skills): reusable skills for Codex and Claude Code.
- [Experiments](${GITHUB_URL}/experiments): compiler, CPU and machine learning benchmarks.
- [Moto Stupid GP](${GITHUB_URL}/moto-stupid-gp): multiplayer motorcycle racing in the browser.
- [Portico demo](${BASE_URL}/portico-demo/index.html): Microsoft's Direct3D 9 tutorials running unchanged in the browser on [Portico](https://github.com/matteodante/portico), an open-source library under MPL-2.0.

## Articles

- [Articles](${BASE_URL}/en/blog): personal stories, in English, about how Matteo’s projects started.
- [I built a video editor to avoid paying for After Effects](${BASE_URL}/en/blog/building-a-video-editor): why Matteo went from trying free alternatives to writing his own desktop editor.
- [I wanted to edit a whole drone flight in one place](${BASE_URL}/en/blog/droneclean-shadow-removal): how flying a DJI Avata 2 shaped an editor for drone footage.
- [What happens when an old Windows game asks a browser to draw?](${BASE_URL}/en/blog/portico-direct3d9-webgl2): how Portico translates DirectX 9 drawing instructions for a browser.
- [I brought a game from my childhood back to life in a browser](${BASE_URL}/en/blog/porting-a-windows-mmo-client-to-the-browser): returning to a childhood online game on a private test server. The game is unnamed and nothing from it is distributed.
- [I wanted to keep my most personal AI conversations in one place](${BASE_URL}/en/blog/filo-memory): keeping an encrypted journal locally, choosing a model and correcting what it remembers. Filo is experimental software for self-reflection.
- [I didn’t want a monthly bill for a contact form](${BASE_URL}/en/blog/miniform-self-hosted-form-inbox): why a small contact form on an existing server made sense for Matteo’s sites.
- [I wanted Matt Pocock’s teaching idea on my iPhone](${BASE_URL}/en/blog/maestro-learning-goals-and-practice): turning the idea behind Matt Pocock’s Teach skill into an iPhone app.
- [The first app I ever made was for the gym](${BASE_URL}/en/blog/gymtree-workout-and-coaching): how a love of training led to a first app and an AI-assisted workout plan.
- [Somewhere along the way, my CV became a game](${BASE_URL}/en/blog/portfolio-cockpit-playable-cv): how a portfolio grew into a space game with five planets and a playable CV.

## Contact

- [Discuss a project on Cal.com](${CAL_BOOKING_URL}): Matteo's project booking page.
- [Email](mailto:${EMAIL}): project enquiries and requests for detailed CV access.
- [GitHub](${GITHUB_URL}): public projects and code.
- [LinkedIn](${LINKEDIN_URL}): professional profile.

## Optional

- [Public CV summary — English](${BASE_URL}${CV_MARKDOWN_PATHS.en}): Markdown.
- [Profilo CV pubblico — Italiano](${BASE_URL}${CV_MARKDOWN_PATHS.it}): Markdown.
- [Public CV PDF — English](${BASE_URL}/resume/cv-en.pdf): downloadable summary.
- [Profilo CV pubblico PDF — Italiano](${BASE_URL}/resume/cv-it.pdf): sintesi scaricabile.

`
