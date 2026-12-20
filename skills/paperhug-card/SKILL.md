---
name: paperhug-card
description: Create, refine, preview, and print greeting cards with the Paperhug CLI on an OpenClaw host. Use when a user asks to make a card, an event ticket, a sheet of gift or date-night coupons, a certificate or award, revise a card draft, preview a printable card, or send a card to a configured local printer.
---

# Paperhug Card

Use Paperhug for chat-driven greeting cards that are created, refined, previewed, and printed from the local OpenClaw host.

## Runtime Contract

Paperhug is a CLI skill. The runtime must have:

- `paperhug` installed and available on `PATH`, or a `paperhugBin` config value.
- `OPENAI_API_KEY` available when `provider` is `openai`.
- A configured printer when the user asks to print.
- `jq` available if you read OpenClaw skill config from `OPENCLAW_CONFIG_PATH`.

Paperhug is not yet published to the npm registry. Install the versioned
release asset when the command is unavailable:

```bash
npm install -g https://github.com/rogerchappel/paperhug/releases/download/v0.1.0/paperhug-0.1.0.tgz
```

Read config from the OpenClaw skill entry when available:

```bash
CONFIG_PATH="${OPENCLAW_CONFIG_PATH:-${OPENCLAW_STATE_DIR:-$HOME/.openclaw}/openclaw.json}"
PAPERHUG_BIN=$(jq -r '.skills.entries["paperhug-card"].config.paperhugBin // "paperhug"' "$CONFIG_PATH" 2>/dev/null)
PAPERHUG_CARDS_DIR=$(jq -r '.skills.entries["paperhug-card"].config.cardsDir // empty' "$CONFIG_PATH" 2>/dev/null)
PAPERHUG_PRINTER=$(jq -r '.skills.entries["paperhug-card"].config.printer // env.PAPERHUG_PRINTER // empty' "$CONFIG_PATH" 2>/dev/null)
PAPERHUG_PROVIDER=$(jq -r '.skills.entries["paperhug-card"].config.provider // "openai"' "$CONFIG_PATH" 2>/dev/null)
OPENAI_API_KEY=$(jq -r '.skills.entries["paperhug-card"].env.OPENAI_API_KEY // env.OPENAI_API_KEY // empty' "$CONFIG_PATH" 2>/dev/null)
: "${PAPERHUG_BIN:=paperhug}"
: "${PAPERHUG_CARDS_DIR:=$HOME/Paperhug/cards}"
: "${PAPERHUG_PROVIDER:=openai}"
PAPERHUG_CARDS_DIR="${PAPERHUG_CARDS_DIR/#\~/$HOME}"
export OPENAI_API_KEY PAPERHUG_PRINTER
```

If `OPENAI_API_KEY` is empty and the provider is `openai`, stop and ask the user to add the Paperhug OpenAI secret in CrewCMD.

## Create A Draft

Collect only the missing essentials:

- occasion
- recipient
- sender
- card idea or tone
- visual style
- whether cover text should be printed separately or left to the generated image

Then create the card:

```bash
"$PAPERHUG_BIN" custom \
  --for "$RECIPIENT" \
  --from "$SENDER" \
  --idea "$IDEA" \
  --style "$STYLE" \
  --message "$MESSAGE_BRIEF" \
  --provider "$PAPERHUG_PROVIDER" \
  --out "$PAPERHUG_CARDS_DIR" \
  --force
```

Use `birthday`, `mothers-day`, `fathers-day`, `anniversary`, `thank-you`, `congratulations`, or `new-baby` instead of `custom` when the occasion is clear.

Use `--no-cover-title` when the generated image should carry any stylized text itself.

Reply with:

- occasion, recipient, sender, and style
- the inside message
- cover concept summary
- generated `card.pdf` path
- generated `preview.svg` path
- suggested next actions: refine text, try another image, or print

Do not print after creating a draft.

## Event Tickets

Use `paperhug tickets` for a dated invitation or admission ticket. Use
`coupons` for redeemable promises and voucher sheets. Start with the
`royal-circus` preset for a playful premiere or theatre look.

Ask only for a missing title or date that cannot be inferred. Use the
user's confirmed start and end times, venue, dress code and cast; leave unknown
optional fields out. Save a ticket JSON draft with the event details separate
from the design. For example:

```json
{
  "preset": "royal-circus",
  "title": "Vision Night",
  "kicker": "Royal Premiere",
  "billing": "Starring Alex and Jamie",
  "date": "2027-01-01",
  "startsAt": "19:15",
  "endsAt": "21:15",
  "venue": "Marigold Studio Hall",
  "series": "Quarterly Series",
  "admission": "Admit Two",
  "dressCode": "Smart Casual"
}
```

```bash
"$PAPERHUG_BIN" tickets "$TICKET_JSON" --out "$TICKET_OUTPUT_DIR"
```

Keep the original JSON and prior output on revision. Copy the draft, change
only the requested fields, and render to a new directory. For example, a
quarterly event changes `series` only; do not invent the later dates. Check
the cropped proof for fit, especially after changing a long venue or title.
Deliver the cropped proof and the A4 print PDF. This command is offline.
A print-ready ticket is not permission to print; for manual printing use A4
portrait at 100%, not greeting-card duplex.

## Gift Coupon Sheets

Use this when the user wants printable "IOU" style coupons: date nights, a spa day at home, a hug, a day off from the kids, breakfast in bed. The output is one A4 portrait PDF with dashed cut lines.

Have a short conversation first. Ask only what is missing:

- who they are for and the relationship (partner, husband, wife, friend, mum, kids)
- the vibe: romantic, cosy, funny, practical, adventurous
- how many coupons (8 fits one 2x4 page, 12 fits one 3x4 page, 4 tickets per 1x4 page)
- any ideas they already have, and anything to avoid
- whether to fill in when/where now or leave them blank to write by hand

Then suggest a list of ideas and let them pick, swap or edit before rendering. Good starting points:

- Romantic: date night in, get dressed up, a bath for two, a slow dance in the kitchen, a picnic at sunset, stargazing
- Pampering: spa day at home, breakfast in bed, a foot rub, a lie-in, an uninterrupted nap
- Practical gifts of time: a day away from the kids, I do the school run, a chore of your choice, car washed and filled
- Small and sweet: one very long hug, kisses on request, you pick the film, a love letter, a home-cooked favourite
- Friends and family: coffee and a long catch-up, a day trip, a cooking lesson, a movie night, a walk and talk

Writing each coupon:

- `for`: a short tag, e.g. `For Her`, `For Him`, `For Us`, `For You`, `For Mum`. Keep it under 14 characters.
- `title`: 2 to 5 words, title case, e.g. `Spa Day at Home`.
- `description`: one warm sentence, roughly 12 to 22 words, saying what is included. Text auto-scales to fit; longer descriptions will use smaller font sizes to fit all content.
- `when` / `where`: short (under 18 characters) or empty strings to leave a line to write on.

Pick a theme to match the mood. Suggest one rather than asking cold:

- `classic`: navy, gold and red on white, rounded corners. Clean and cheerful, and uses the least ink.
- `cinema`: an old cinema ticket. Cream stock, deep red and gold, scooped corners and a numbered stub. Good for date nights and anything playful or retro.
- `ballet`: a theatre or ballet ticket. Blush, plum and rose gold. Good for romantic, elegant or pampering gifts.

The `1x4` layout is a long ticket with a tear-off stub; it suits `cinema` and `ballet` best. The stub reads ADMIT ONE; set `"stub": "Admit two"` for couples' coupons.

Write the sheet to a JSON file, then render:

```json
{
  "title": "Date Night Coupons",
  "subtitle": "Little promises, redeemable any time.",
  "layout": "1x4",
  "theme": "cinema",
  "stub": "Admit two",
  "footer": "",
  "coupons": [
    { "for": "For Her", "title": "Spa Day at Home", "description": "Candles, a face mask, a long bath and a foot rub. Phones off, nothing to do but relax.", "when": "", "where": "Our bathroom" }
  ]
}
```

```bash
"$PAPERHUG_BIN" coupons "$SHEET_JSON" --out "$PAPERHUG_CARDS_DIR/coupons"
```

`title`, `subtitle` and `footer` are optional. `--layout`, `--theme`, `--title` and `--subtitle` override the file. Extra coupons flow onto more pages. Only plain Latin text prints; curly quotes and dashes are flattened and emoji are dropped. Reply with the coupon list and the `coupons.pdf` path, and remind them to print at 100% scale. See `examples/date-night-coupons.json`.

## Certificates

Use this when the user wants to celebrate someone achieving something: a child's milestone, a partner's big moment, a friend's finish line. Each certificate is one A4 landscape page.

Ask only what is missing:

- who it is for and the relationship (child, partner, parent, friend, team mate)
- what they did, in the user's own words; ask for one specific detail that makes it personal
- who it is from and the date (default to today)
- the mood: proud and formal, or playful and silly

Suggest achievements if they are stuck:

- Kids: riding a bike without training wheels, first chapter book, swimming a length, sleeping in their own bed all week, being brave at the dentist, tidiest room, kindest big sister, potty training champion, lost first tooth
- Grown-ups: finishing a marathon or a couch-to-5k, passing a driving test, a new job or promotion, graduating, a year sober, finishing a big project, surviving the newborn months
- Just for fun: World's Best Hugger, Master of the Barbecue, Chief Spider Remover, Outstanding Dad Jokes, Best Navigator (Mostly)

Writing each certificate:

- `title`: `Certificate of <Thing>` prints "CERTIFICATE OF" small and the rest large, e.g. `Certificate of Bravery`. Any other title prints as is. Keep it short.
- `name`: the recipient as they like to be called.
- `achievement`: one sentence that starts with "For ...", roughly 12 to 28 words, with a specific detail. It is centred over up to three lines.
- `seal`: the badge text, up to 14 characters and split over two lines when long, e.g. `Well done`, `Super star`, `Bookworm`, `Legend`.
- `badge`: `star`, `rosette` (with ribbons) or `heart`. Each theme has a default; kids love the star.
- `date`, `signedBy`: optional; leave empty for a blank line to sign by hand. `signedLabel` changes the word under the signature line.

Themes: `classic` (navy and gold on white, rosette), `gold` (cream and gold with a red rosette, a formal award), `ballet` (blush and plum with a heart, elegant), `kids` (bright bunting, stars and confetti with a big star badge). For 4 to 7 year olds use `kids`, keep the achievement to simple words they can read, and make the seal a fun title like `Super star` or `Brave bean`.

`orientation` is `landscape` (default) or `portrait`; portrait gives the badge its own row and suits a fridge or bedroom wall.

`theme`, `orientation`, `badge`, `signedBy`, `date`, `seal`, `title` and `footer` can be set once at the top level and are used for every certificate unless one overrides them. See `examples/kids-certificates.json`.

```bash
"$PAPERHUG_BIN" certificates "$CERTIFICATES_JSON" --out "$PAPERHUG_CARDS_DIR/certificates"
```

Reply with a short summary of each certificate and the `certificates.pdf` path, and suggest printing at 100% on A4 card.

## Refine A Draft

Use the most recent unambiguous `project.json` for the conversation. If there are multiple possible cards, ask which draft to refine.

```bash
"$PAPERHUG_BIN" refine "$PROJECT_JSON" --note "$USER_FEEDBACK"
"$PAPERHUG_BIN" render "$PROJECT_JSON"
```

Preserve the prior project unless the user explicitly asks to replace it. After refinement, reply with the updated inside message and paths.

## Print

Print only after an explicit user request such as "print it" or "send this card to the printer".

Before printing:

- verify the latest draft is unambiguous
- verify `card.pdf` exists
- verify printing is enabled in config when `allowPrint` is present
- use the configured printer, not arbitrary user-supplied printer names

Dry-run if anything is unclear:

```bash
"$PAPERHUG_BIN" print "$PROJECT_JSON" --printer "$PAPERHUG_PRINTER" --dry-run
```

Print:

```bash
"$PAPERHUG_BIN" print "$PROJECT_JSON" --printer "$PAPERHUG_PRINTER"
```

Report the printer name, A4 landscape short-edge duplex settings, and job output. Never print automatically after generation or refinement.

## Safety

- Never reveal API keys or raw secret values.
- Tell the user when reference photos or provider-backed image generation will send data to an external service.
- Prefer `provider none` for tests or dry runs.
- Keep output concise and action-oriented.
