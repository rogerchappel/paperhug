# paperhug

`paperhug` is a CLI-first kit for making print-at-home greeting cards. It turns an occasion, recipient, style, message brief, and optional reference images into a self-contained card folder with prompts, project JSON, preview art, and A4 PDFs.

The default provider is `none`, which means **no network calls, no hidden uploads, and no API keys**. For generated cover artwork, set `OPENAI_API_KEY` and use `--provider openai`; paperhug saves the image into the project and embeds it in the printable foldable PDF.


## App surfaces

Paperhug is growing from a CLI into an app-friendly open-source toolkit:

- `src/` keeps the existing CLI and Node PDF pipeline.
- `packages/app-core/` contains browser-safe card draft, prompt, PDF export, style, and print-intent logic.
- `apps/web/` is a React/Vite web app for local/PWA use with PDF/project downloads.
- `apps/mobile/` is a React/Vite + Capacitor shell for iOS and Android with native share-sheet PDF handoff.

Run the app shells with:

```bash
npm run dev:web
npm run build:web
npm run build:mobile
```

See [`docs/APP_ARCHITECTURE.md`](docs/APP_ARCHITECTURE.md) and [`docs/CAPACITOR_MOBILE_APP_DESIGN.md`](docs/CAPACITOR_MOBILE_APP_DESIGN.md) for the web/mobile direction.

## Quick start

`paperhug` is not yet published to the npm registry. Install the versioned
tarball from the GitHub release:

```bash
npm install --global https://github.com/rogerchappel/paperhug/releases/download/v0.1.0/paperhug-0.1.0.tgz
paperhug --help
```

The release tag and tarball name match the version in `package.json`. Once a
release is available from npm, `npx paperhug` will be the shorter
registry-backed path. Until then, run the installed CLI directly:

```bash
paperhug birthday \
  --for "Mum" \
  --from "Roger" \
  --style "warm watercolour Australian native flowers" \
  --message "funny, grateful, not cheesy" \
  --provider none
```

Output:

```text
dist/birthday-for-mum/
  project.json
  prompts/image-prompt.txt
  prompts/text-prompt.txt
  assets/front.svg
  front.pdf
  back.pdf
  card.pdf
  preview.svg
  README.txt
```

Print with `paperhug print dist/birthday-for-mum/project.json --printer <name>` to force A4 landscape and double-sided short-edge duplex. If printing manually, use A4 landscape at 100% scale and double-sided/short-edge flip, then fold on the centre line.

## Commands

```bash
paperhug quick <occasion> --for <name> [options]
paperhug birthday --for Mum --message cheerful
paperhug wizard
paperhug refine <project.json> --note "less cheesy"
paperhug render <project.json>
paperhug tickets <ticket.json> [--preset royal-circus] [--out <dir>]
paperhug coupons <coupons.json> [--layout 2x4|3x4|1x4] [--theme classic|cinema|ballet] [--title <text>] [--subtitle <text>] [--out <dir>]
paperhug certificates <certificates.json> [--theme classic|gold|ballet|kids] [--orientation landscape|portrait] [--out <dir>]
paperhug print <project.json|card.pdf> [--printer <name>] [--no-duplex] [--dry-run]
paperhug templates [list]
paperhug providers [list]
```

### Useful options

- `--for <name>` — recipient label.
- `--from <name>` — sender label. Defaults to `Me`.
- `--style <style>` — built-in style ID or freeform art direction.
- `--message <brief>` — tone/content brief.
- `--idea <story>` — freeform concept for the artwork prompt and inside message.
- `--text <message>` — exact printable message.
- `--title <title>` — cover title override.
- `--no-cover-title` — leave readable cover text out of prompts and PDF overlays.
- `--inside-style <style>` — inside typography treatment: `classic-serif`, `modern-sans`, `typewriter`, or `script`.
- `--reference <path>` — local reference image path; repeat the option to supply more than one.
- `--provider none` — prompt-only mode. This is the default.
- `--provider nano-banana` — recognized placeholder; artwork generation is not implemented yet.
- `--provider openai` — generate front-cover artwork with OpenAI Images and embed it into the printable PDF.
- `--model <model>` — override the selected provider model, for example `gpt-image-1.5`.
- `--out <dir>` — output base directory.
- `--force` — replace an existing output folder.

### Printing

`paperhug print` shells out to the system `lp` command and always includes explicit A4 landscape print options. By default it also requests double-sided short-edge duplex, which matches the landscape half-fold card layout. Use `--no-duplex` only when you want to print pages separately. Set `PAPERHUG_PRINTER=<name>` or pass `--printer <name>` to pick a printer. Use `--dry-run` to print the planned `lp` arguments without sending the file to a printer.


## Event tickets

`paperhug tickets` makes one invitation ticket with an Admit Two stub. The
`royal-circus` preset combines velvet curtains, drawn gold ornament and a
bundled display face. It runs offline without a provider, installed display font
or printer.

```bash
paperhug tickets examples/royal-circus-ticket.json --out dist/vision-night
```

The same layout renders to `ticket.pdf` (A4 portrait with cut marks) and
`ticket-preview.pdf` (a cropped proof). Print the A4 sheet at 100% using the
PDF viewer, not the greeting-card duplex command. Re-rendering replaces those
two output files; the input JSON is unchanged.

Set `title` and `date` (YYYY-MM-DD). Optional single-line fields are
`kicker`, `billing`, `topics`, `tagline`, `venue`, `series`, `admission`,
`dressCode` and `serial`. Use 24-hour HH:MM for optional `startsAt` and
`endsAt`; an end time needs a start. The rendered date and time are local
labels, not a booking or calendar event. A series label such as Quarterly Series
does not generate future dates. Smart quotes and dashes are normalised; other
text uses printable ASCII. The display outlines and their OFL notice are in
[`src/ticket-assets`](src/ticket-assets).

## Gift coupons

`paperhug coupons` turns a JSON file into an A4 portrait sheet of cut-out gift coupons: date nights, a spa day at home, a hug, a day off from the kids. Each coupon has a short "For Her / For Him / For Us" tag, a title, a one-sentence description, and When / Where lines that can be filled in or left blank to write by hand.

```bash
paperhug coupons examples/date-night-coupons.json --layout 1x4 --theme cinema
```

- Layouts: `2x4` (8 per page), `3x4` (12 smaller coupons), `1x4` (long tickets with a tear-off "Admit one" stub).
- Themes: `classic` (navy and gold), `cinema` (cream ticket stock, deep red, numbered stubs), `ballet` (blush, plum and rose gold).
- Optional sheet `title`, `subtitle`, `footer`, and `stub` text. More coupons than fit on a page flow onto more pages.

```json
{
  "title": "Date Night Coupons",
  "subtitle": "Little promises, redeemable any time.",
  "layout": "2x4",
  "theme": "cinema",
  "coupons": [
    { "for": "For Her", "title": "Spa Day at Home", "description": "Candles, a face mask, a long bath and a foot rub.", "when": "", "where": "Our bathroom" }
  ]
}
```

## Certificates

`paperhug certificates` makes one A4 certificate per page for celebrating an achievement: a first bike ride, a chapter book, a marathon, a new job.

```bash
paperhug certificates examples/kids-certificates.json --theme kids --orientation portrait
```

- Themes: `classic`, `gold` (formal award), `ballet`, and `kids` (bunting, stars, confetti and a big star badge, made for 4 to 7 year olds).
- Badges: `star`, `rosette` or `heart`, with up to 14 characters of `seal` text such as `Super star`.
- Orientation: `landscape` (default) or `portrait`.
- Each certificate needs a `name` and an `achievement` ("For ..."). `title` beginning "Certificate of" is split into a small kicker and a large word. `date` and `signedBy` print above their lines, or leave them empty to sign by hand.
- `theme`, `orientation`, `badge`, `seal`, `signedBy`, `date`, `title` and `footer` can be set once at the top level for every certificate.

Coupons and certificates use the built-in PDF fonts, so text is limited to plain Latin characters: curly quotes and dashes are straightened and emoji are dropped. Print at 100% scale.

## Occasions

Built-in occasion templates:

- birthday
- mothers-day
- fathers-day
- anniversary
- thank-you
- congratulations
- new-baby
- custom

## Providers

`paperhug` has a provider registry with a CI-safe offline default and optional API-backed artwork generation:

- `none` — ready now, CI-safe, no network calls.
- `openai` — uses `OPENAI_API_KEY` to generate front-cover artwork with OpenAI Images. Default model: `gpt-image-1.5`. The generated JPEG is saved as `assets/front.jpg` and embedded into `card.pdf`.
- `nano-banana` — documented placeholder for Gemini-style image generation with references.

Image-generation example:

```bash
OPENAI_API_KEY=... paperhug birthday \
  --for "Mum" \
  --from "Roger" \
  --style "warm watercolour Australian native flowers" \
  --message "funny, grateful, not cheesy" \
  --provider openai \
  --force
```

Idea-driven inside-message example:

```bash
paperhug custom \
  --for "Mum and Dad" \
  --from "Roger, Sarah, Arthur and Henry" \
  --style "classic alpine storybook illustration, mountain meadow, warm family adventure" \
  --idea "Mum and Dad escaping through the mountains to their new cabin" \
  --inside-style script \
  --no-cover-title
```

Run:

```bash
paperhug providers list
```

## Reference images

Reference images are local-first. In prompt-only mode, `paperhug` copies them into the output folder and records metadata in `project.json`; it does not upload them.

```bash
paperhug quick mothers-day \
  --for "Mum" \
  --style "warm watercolour garden" \
  --reference ./family-photo.jpg \
  --message "warm, grateful, a little funny"
```

## Inside picture

A card can carry a picture on the inside-left panel, opposite the message. Add
`insideArtwork` to the card's `project.json`, then re-render:

```json
"insideArtwork": { "path": "assets/inside.jpg", "width": 1600, "height": 900 }
```

```bash
paperhug render dist/birthday-for-mum/project.json
```

The image must be an RGB JPEG; `path` is relative to the card folder, and
`width` and `height` are its pixel size. It is scaled to fit the panel and
centred, so it keeps its shape.

`backArtwork` takes the same fields and puts a picture on the back cover
(the outside-left panel), above the "Made with love" line.

## Development

```bash
npm ci
npm test
npm run smoke
npm run dependency:audit
bash scripts/validate.sh
npm run release:check
```

## Package contents

The npm package allowlist includes the runtime files plus the public support
documents needed for release review: `README.md`, `LICENSE`, `SECURITY.md`, `CHANGELOG.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`.
Run `npm run package:smoke` or `npm pack --dry-run` before publishing to
confirm the CLI, runtime entrypoint, templates, skill, and support docs are
still present in the tarball.

## Release readiness

Run the same checks that CI uses before opening a release PR:

```sh
npm run release:readiness
npm run release:check
```

`release:readiness` validates repository metadata, the package files allowlist, package smoke coverage, and CI placeholder cleanup. `release:check` runs the project build, test, smoke, and package dry-run checks where configured.
Release readiness audits production dependencies with
`npm run dependency:audit` (`npm audit --omit=dev`) and the complete development
and build-tool dependency tree with `npm run dependency:audit:all` (`npm audit`).
Keep the committed root lockfile current so the web and mobile workspaces
resolve the same audited Vite/PostCSS dependency graph.
The current audited baseline resolves Vite 6.4.3, PostCSS 8.5.23, and
`@babel/core` 7.29.7. Verify a dependency refresh from a clean checkout with
`npm ci`, `npm run build`, `npm test`, `npm run dependency:audit`,
`npm run dependency:audit:all`, and `npm run release:check`.

### Publishing to npm

Releases are published by pushing a `v<version>` tag whose version exactly
matches `package.json`. The release workflow runs the complete release check,
packs one tarball, publishes that same artifact with npm provenance, and then
attaches it to the GitHub release. If the exact npm version already exists,
publishing is skipped so rerunning the workflow is safe.

Configure `paperhug` on npmjs.com as a trusted publisher for the GitHub
repository `rogerchappel/paperhug`, workflow `release.yml`, and no environment
(unless the workflow gains one). No long-lived npm token is required. Pull
requests that affect release files run the dry-run workflow, which uploads an
inspectable package artifact but never publishes it.

Before tagging, run `npm ci && npm run release:check`, update the package
version, and review `npm pack --dry-run`. If publishing fails, do not move or
reuse the tag for different contents: fix the workflow or trusted-publisher
configuration and rerun the failed job. Alternatively, run the **Release**
workflow manually with the existing tag (for example, `v0.1.0`); manual
recovery checks out that exact tag and is safe to repeat. The workflow waits
for npm registry propagation, verifies the exact version and integrity, and
runs that exact package's `paperhug --help` command before creating or
repairing the GitHub release. If npm already contains the version,
verify it with `npm view paperhug@<version> version dist.integrity` and rerun
only to recover the GitHub release step.

## Limitations

- Prompt-only mode is local and offline, but generated card folders can contain
  personal names, messages, and copied reference-image metadata.
- OpenAI image generation requires an explicit `OPENAI_API_KEY` and may send
  prompt text and selected reference content to the configured provider.
- Printing uses the host `lp` command and depends on the local printer driver
  accepting the requested A4 landscape and duplex options.

## License

MIT
