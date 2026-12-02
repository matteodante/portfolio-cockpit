# CV maintenance

Keep the CV in English and Italian, preserving `public/images/profile-pic.jpeg`
in the standard CH/EU versions while maintaining ATS-safe no-photo variants for
blind/international portals.

- **Full private CV** (`private-src/cv-{en,it}.pdf` and `cv-{en,it}-nophoto.pdf`):
  2 A4 pages, balanced without splitting a role header from its bullets.
- **Public summary CV** (`public/resume/cv-{en,it}.pdf`): 1 A4 page, skeletal
  employer list only (no employer bullets, metrics, client names, internal
  architectures, permit status, or notice period).
- **Headline**: `Senior Software Engineer · AI Systems & Full-Stack` (IT:
  `Senior Software Engineer · Sistemi AI & Full-Stack`).
- **Education**: keep neutral (`Computer Science Studies — Unitelma Sapienza,
  Rome (2018–2021)` / `Studi in Informatica — Unitelma Sapienza, Roma
  (2018–2021)`).
- Keep **Java** in the skill lists (do not infer Java employer roles).

## Sources and privacy

- Public summaries: `public/resume/cv.md`, `cv.it.md`, and `cv-{en,it}.tex`.
- Full CV: ignored `private-src/cv-{en,it}.{md,tex}` and
  `private-src/cv-{en,it}-nophoto.tex` (wraps `cv-{en,it}.tex` with `\def\NOPHOTO{}`).
- Assistant: `PROFILE_PUBLIC` in `app/api/chat/route.ts` and the ignored
  `private-src/chat-profile.md`.
- Private cockpit translations: `private-src/{en,it}.private.json`.
- Public skill labels: `lib/i18n/translations/{en,it}.json`.

The `.enc` blobs are the source of truth for private content: before editing
on a machine whose `private-src/` may be older, decrypt the current blobs
into it first, or re-encrypting will drop later changes.

Keep professional roles separate from personal projects. Go, Python, Rust and
Swift are evidenced by personal projects. The current project selection is:

- Featured products: **DroneClean**, **Maestro**, **GymTree**
- Selected open source: **Filo** (experimental self-reflection software,
  non-clinical), **Portico** (MPL-2.0; do not name the underlying Windows MMO
  game), **claude-local-docs**, **matteodante.it**

PiùUDITO is intentionally excluded from the CV. Keep detailed employer scope,
client names, team sizes, citizenship/work-permit status, notice period, and
internal metrics in the private CV/profile only.

## Compile and verify

All `.tex` files use XeTeX (`fontspec` + `texgyreheros` with
`Ligatures=NoCommon`), linear `\roleHeader` / `\roleSummary` paragraphs (never
`tabular*` for experience headings), and plain text contact links (no icon
fonts) so `pdftotext` preserves linear reading order with zero ligature or
glyph artifacts.

Use Tectonic from each source directory so relative photo paths resolve:

```sh
(cd private-src && tectonic cv-en.tex && tectonic cv-en-nophoto.tex && tectonic cv-it.tex && tectonic cv-it-nophoto.tex)
(cd public/resume && tectonic cv-en.tex && tectonic cv-it.tex)
```

For each PDF:
1. Check `pdfinfo` reports 2 pages for `private-src/` PDFs and 1 page for
   `public/resume/` PDFs.
2. Extract text with `pdftotext <file>.pdf -` and verify linear reading order,
   zero `[\uFB00-\uFB06]` ligatures, zero icon-font artifacts, and no private
   employer details leaked into `public/resume/`.
3. Inspect the rendered PDF pages visually for clipping, spacing, accents, and
   page-break balance. Keep any private renders under the ignored
   `private-src/` directory.

Only after verification, run:

```sh
bun run encrypt:private
bun run check
bun run build
```

Never add private plaintext or private rendered previews to Git. The
encrypted `.enc` files are the deployable full CV and assistant profile.

## Encryption key configuration

The owner chose the same passphrase for access and encryption on 2026-10-05.
`CV_ACCESS_PASSWORD` holds that passphrase. `CV_DECRYPT_KEY` remains a
base64-encoded 32-byte AES key, derived with Node's `scryptSync` from the
passphrase and the base64-decoded random 32-byte `CV_DECRYPT_SALT`.
Derivation parameters: `N: 131072`, `r: 8`, `p: 1`,
`maxmem: 256 * 1024 * 1024`, output length 32 bytes.

Keep the passphrase, salt and derived key in local/Vercel environment
configuration, never in Git. The runtime reads the derived key; it does not
derive it on each request. Changing the encryption key requires re-encrypting
all seven blobs and deploying them with the matching production key.
`load-encrypted.ts` resolves reads within the three literal asset directories
so Next's tracing stays bounded. Keep `outputFileTracingIncludes` in place.

## Download filename

`cvDownloadFilename` in `lib/constants/site.ts` produces
`matteo-dante-cv-YYYY-MM-DD.pdf` using the current date in `Europe/Rome`.
The links set it at click time; the full PDF endpoint sets the same name
in `Content-Disposition`. Locale and access checks still select the
appropriate document. The source filenames and static public URLs remain
stable. The date denotes download day, not the date of a content revision.
For public PDFs, `next.config.ts` sets `Content-Disposition: inline` without
a filename. Vercel otherwise adds the source filename, which browsers prefer
over the dated `download` attribute. Verify the actual saved filename after
deployment, as this default header is absent from the local Next server.
