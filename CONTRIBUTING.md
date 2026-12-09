# Contributing to IslandHero

Thanks for helping neighbours help each other. IslandHero runs live at [islandhero.org](https://islandhero.org).

## Run it locally (no keys needed)

```bash
npm install
cp .env.example .env      # SMS and Telegram are simulated by default
npm run seed              # optional: sample Heroes for the network graph
npm run dev               # http://localhost:3000
```

- SMS codes are printed in the server log and shown on screen.
- Telegram is simulated at <http://localhost:3000/dev/telegram>; it runs the same bot code as the real webhook.

## Making a change

1. Fork the repo and create a branch from `main` (`feature/short-name` or `fix/short-name`).
2. Keep changes focused; one topic per pull request.
3. Check types before you open the PR: `npx tsc --noEmit`, then `npm run build`.
4. Describe what changed and how you tested it. Screenshots help for UI changes, at desktop and phone width.

## Ground rules

- **Never commit secrets.** `.env` is git-ignored. Put new settings in `.env.example` with an empty or placeholder value.
- **Privacy first.** Requester phone numbers must never appear on public pages or APIs. Only the Hero who accepts gets them, inside Telegram.
- **Plain words.** People use this under stress. Write short, sentence-case labels that say what happens next.
- **Accessible.** Use 44px touch targets and visible focus, and make sure it works on small phones.
- **Locations** come from `scripts/data/islands.txt` and `scripts/data/resorts.txt`. Edit those and run `python3 scripts/data/build-areas.py`; don't edit `src/lib/areas-data.ts` by hand.

## Good first issues

- Dhivehi (ދިވެހި) interface translation
- Voice input that understands Dhivehi (server-side speech-to-text)
- Hero availability hours / do-not-disturb
- Admin view for moderating requests

## Reporting a security problem

Please don't open a public issue for security problems. Contact the maintainers privately first.
