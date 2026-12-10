# IslandHero — urgent help from your neighbours

Live at **[islandhero.org](https://islandhero.org)** · Open source (MIT) · [Contributing](CONTRIBUTING.md)

Next.js 15 (App Router) + SQLite (better-sqlite3). Anyone can ask for help in one box (typed or spoken), verified by an SMS code. Volunteers ("Heroes") join with a location, a nickname and a phone code, then subscribe to a Telegram bot by QR code. Every subscribed Hero gets each request with **I can help** / **Not possible**; the first to accept gets the requester's number, everyone else is told who took it, and the Hero marks it done from Telegram.

## Run it

```bash
npm install
cp .env.example .env      # defaults work for local development
npm run seed              # optional: 30 sample Heroes so the network isn't empty
npm run dev               # http://localhost:3000
```

With the defaults:

- **SMS is simulated.** Codes are printed in the server log, shown on screen in development, and listed in the simulator.
- **Telegram is simulated** at <http://localhost:3000/dev/telegram>. The simulator runs the same bot code as the real webhook: press Start as a Hero, tap *I can help*, *Not possible* or *Mark as done*.

## Go live

1. **Telegram bot.** Create one with [@BotFather](https://t.me/BotFather), then set `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME` and a random `TELEGRAM_WEBHOOK_SECRET` in `.env`.
   - On a server with https: set `APP_URL` and run `npm run telegram:set-webhook`.
   - On your laptop (no public URL): run `npm run telegram:poll` in a second terminal next to `npm run dev`.
2. **SMS and OTP with MessageOwl.** Fill these in `.env`, then restart:
   ```env
   SMS_PROVIDER=msgowl          # requester updates ("Hero accepted", "completed")
   OTP_PROVIDER=msgowl          # MessageOwl's OTP service makes and checks the 6-digit codes
   MSGOWL_ACCESS_KEY=...        # scope message.write (plus account.balance.read, sms_headers.read for the check)
   MSGOWL_SENDER_ID=...         # an approved sender ID
   ```
   Check the keys with `npm run sms:check` (balance and sender IDs), `npm run sms:check -- 7771234` (test SMS) and `npm run sms:check -- 7771234 otp` (test code).
   Prefer IslandHero making its own codes? Keep `OTP_PROVIDER=local`: codes are then sent as normal SMS through `SMS_PROVIDER`.
   Any other gateway: `SMS_PROVIDER=webhook` plus `SMS_WEBHOOK_URL` (receives `{"to","message"}`).
3. **AI category (optional).** Set `ANTHROPIC_API_KEY`. Each request is then categorised by Claude (English or Dhivehi) before Heroes are alerted; without a key a keyword guess is used.
4. **Secrets.** Set a long random `OTP_SECRET`.
5. `npm run build && npm start`. The simulator and on-screen codes switch off in production.

SQLite lives at `DATABASE_PATH` (default `./data/ehee.db`, WAL mode). Back that file up. It needs a server with a persistent disk (a VPS such as your DigitalOcean droplets), not a serverless host.

## Deploy (islandhero.org on 200.141.9.105)

Same server and pattern as vksurvey: its own user `ehee`, `/opt/ehee/app`, the database in `/var/lib/ehee/ehee.db`,
settings in `/etc/ehee/env`, systemd service `ehee` on 127.0.0.1:3011, and a Caddy site. SSH is key-based (root@200.141.9.105).

```bash
bash scripts/deploy-server.sh --setup   # first time: user, folders, settings from .env (production values filled in)
bash scripts/deploy-server.sh           # every later release: build, ship, restart, health check
bash scripts/deploy-server.sh --caddy   # once islandhero.org and www point at 200.141.9.105: HTTPS site + Telegram webhook
```

After `--caddy`, Telegram sends updates to the server, so polling on this Mac stops by itself.
Set `TELEGRAM_MODE=webhook` in your local `.env` to keep it off.

## How it fits together

| Path | What |
| --- | --- |
| `src/app/(site)/page.tsx` | Home: Ask for help first, then the Hero network, live requests, Join as Hero |
| `src/components/AskForm.tsx` | One-box request form, code step, live tracker |
| `src/components/HeroNetwork.tsx` | D3 disjoint force-directed graph, one cluster per location, draggable |
| `src/components/JoinHero.tsx` | Location → nickname → phone code → Telegram QR, waits for Start |
| `src/lib/db.ts` | Schema (areas, heroes, requests, otps, notifications, declines, sms_log, dev_messages) |
| `src/lib/otp.ts` | 6-digit codes (own or MessageOwl), 5-minute expiry, 5 tries, 3 codes per number per 10 minutes |
| `src/lib/msgowl.ts` | MessageOwl client: SMS, OTP send/verify, balance, sender IDs |
| `src/lib/bot.ts` | Broadcast, accept (atomic: first tap wins), decline, done, `/start hero_<token>` linking |
| `src/lib/telegram.ts` | Telegram Bot API client, or the simulator when no token is set |
| `src/app/api/*` | `otp`, `requests`, `requests/[code]`, `heroes/join`, `heroes/status`, `network`, `telegram/webhook`, `dev/telegram` |
| `/r/R-1001` | Public tracker page for a request (no phone numbers shown) |

### Privacy

The feed, tracker and network never include phone numbers. A requester's number goes only to the Hero who accepted, inside Telegram. The same goes for the optional house or landmark. "Who is with you" (children, older people, …) goes to Heroes on Telegram but never to public pages; "how soon" is public so the list can show the most urgent first. Heroes are shown by nickname and location only.

### Admin board

`/admin` shows every request on a Jira-style board: Waiting, In progress, Done and Closed. Drag a card to another column to change its status (reopening alerts every Hero again; closing stops anyone accepting it). Click a card for the full details, both phone numbers and the live chat. **All requests** lists everything, archived ones included. The admin area has its own layout (`src/app/admin/layout.tsx`, `src/components/admin`); public pages live in `src/app/(site)`. The numbers in `ADMIN_PHONES` (comma separated) are super admins who can only be changed in `.env`. There are two roles, set on the **Admins** page: an **admin** runs the board, the Heroes and all the chats; a **super admin** also manages admins, texts everyone and deletes requests for good. Admins sign in on **My requests** with the usual SMS code and get an **Admin board** button.

### Admin chat

On a request's page an admin can write to the person who asked, even before any Hero accepts. The first message texts them the private chat link (if the SMS fails, nothing is posted); **Text the link again** resends it, at most every 2 minutes. If a Hero is helping, they get the admin's messages in Telegram too. The board marks a card **New reply in chat** when the requester wrote last.

### Who is on the website

The top of the admin board shows everyone with the website open right now and which page they are on: signed-in people, Heroes and admins by name, everyone else as visitors. It is kept in memory only (`src/lib/presence.ts`) and never stored. The public home page shows just the number.

### Heroes

**Heroes** in the admin menu shows every Hero, as clusters by island (`src/components/admin/AdminHeroMap.tsx`) or as a list. Open one to chat: what an admin writes goes to their Telegram, and what they answer comes back (`src/lib/hero-chat.ts`). A Hero who isn't helping anyone just types to the bot. One who is helping must use Telegram's Reply on the team's message, because anything else they type goes to the person they are helping. The same page changes their name or island, pauses their alerts, or removes them; a removed Hero can't rejoin with that number until put back.

### Group chat

**Group chat** in the admin menu sends a Telegram message to all Heroes or to one island (`src/lib/groups.ts`). Heroes answer with Telegram's Reply on it; their answer shows up on that page and, unless an admin turns it off for that group, goes to the other Heroes too. Heroes can mute each other's messages with the button under them.

### SMS to everyone

Super admins can text everyone who is waiting or being helped, or everyone who has ever asked, from **SMS** in the admin menu (`src/lib/sms-all.ts`). One SMS per number; people whose requests were removed are left out.

MessageOwl is sometimes very slow, so `src/lib/slow-http.ts` opens several connections and uses the first that works. A code that takes over 8 seconds to hand over no longer fails: the person sees the code box and a note that it may be late.

### Asking Heroes again

While a request is waiting, its admin page lists the Heroes on that island and then the rest of the atoll. **Send again** alerts one Hero; **Ask one by one** alerts the next Hero every 2 minutes until someone accepts (`src/lib/dispatch.ts`). Telegram has no read receipts for bots, so alerts carry a **See details** link (`/h/<token>`): the admin sees when a Hero opened it and whether they have it open now. On the Hero graph, clusters with someone waiting blink.

### How it was resolved

Marking a request Done or Closed asks the admin what happened (`src/lib/outcomes.ts`), with an optional note. Everyone sees the answer on the home page under **How requests were resolved** and on the request's own page. A Hero marking it done in Telegram counts as "A Hero helped".

### Admins abroad, and Telegram

Our SMS only reaches Maldivian numbers, so an admin abroad signs in with Telegram (`src/lib/admin-telegram.ts`). A super admin adds them on **Admins** and sends them the invite link (works once, 3 days). Pressing Start connects their Telegram; from then on **/login** to the bot gives a one-time sign-in link. Any admin can connect Telegram from **Telegram alerts** to get a message for every new request; **/alerts** turns it on or off.

### Removing a bad request

**Remove** (in All requests, or on the request's page) takes a request off the public site, closes it and takes its text out of the alerts in Heroes' Telegram. Find it again under All requests → Removed: put it back, or (super admins only) delete it for good.

### Live chat with the Hero

When a Hero accepts, the person who asked gets an SMS with a private chat link (`/c/<token>`). Whatever they type there goes to the Hero's Telegram, and whatever the Hero types to the bot while helping comes back to the page instantly (server-sent events). The chat closes when the request is done. The link is also on **My requests**.

### Stopping code floods

Every SMS code costs money, so `/api/otp` has layered limits (see `LIMITS` in `src/lib/otp.ts`). A code is sent only if it passes all of them:

- Maldivian mobile numbers only (starting with 7 or 9)
- one code a minute per number, at most 3 in 10 minutes and 6 a day
- at most 5 in 10 minutes and 12 a day from one address, and 10 / 30 from the network around it (IPv4 /24, IPv6 /64)
- a ceiling for everyone together: `OTP_MAX_PER_HOUR` (default 60) and `OTP_MAX_PER_DAY` (default 300)
- 5 tries per code, and 20 wrong codes an hour per address

The limits are checked and the code is recorded in one synchronous step, so a burst of parallel calls can't slip past them. Blocked attempts are logged as `[otp blocked]`.

### Languages (English and Dhivehi)

All interface text lives in `src/lib/i18n/en.ts` and `src/lib/i18n/dv.ts`. TypeScript fails the build if a key is missing from either file, so add new text to both. The header button switches language and remembers it in a `lang` cookie; the server renders the page in that language, right to left for Dhivehi.

- **Dhivehi wording** is a draft that needs a native speaker's review before going live. Edit only the text in `dv.ts`.
- **Server error messages** stay in English in the API; `SERVER_ERRORS` (en.ts) and `DV_SERVER_ERRORS` (dv.ts) map them for the browser. Add any new message to both lists.
- **Font:** Faruma when the visitor's device has it, otherwise Noto Sans Thaana (SIL Open Font License, `public/fonts/noto-sans-thaana`). Faruma itself is not served: the copy we were offered carries a copyright line and no licence.
- **Not translated yet:** Telegram alerts and SMS (a Thaana SMS fits about 70 characters instead of 160, so it costs more), and island names.

### Phone helpers, red warnings and escalation

Heroes choose how they help when they join: **in person** (on their island) and/or **by phone** (from anywhere), with an optional self-declared role (counsellor, doctor, nurse / health worker, psychologist, pharmacist, social worker, story teller for children, Islamic sheikh) and the languages they can help in (Dhivehi, English, Bengali, Hindi, Nepali). To add a role or language: `ROLES`/`LANGS` and `ROLE_WORD` in `src/lib/heroes.ts`, plus the labels in `src/lib/i18n/en.ts` and `dv.ts`. In Telegram, `/phone` and `/inperson` switch each on or off and `/status` shows both.

- **Normal times:** a request goes to the Heroes of that island. "Someone to talk to" goes to phone helpers anywhere; "Story for a child" goes to story tellers, then other phone helpers. Where there are none, both go to the Heroes of that island.
- **Red warning** (set in the admin area, under Weather): new requests go to phone helpers only, with "don't go outside, call them now". They are held for in-person Heroes and sent to them, marked "the storm has eased", within a minute of the warning dropping below red.
- **Nobody accepts** (checked every minute, see `src/lib/escalation.ts`): a reminder to the Heroes after `ESCALATE_REMIND_MIN`, an SMS to the person after `ESCALATE_SMS_MIN`, and after `ESCALATE_COORD_MIN` the request goes to the island council's coordinators, else the chat `ESCALATION_CHAT_ID`, else the admins with Telegram alerts on. Requests from before this was added are left alone. If nobody could be alerted at all, the coordinator gets it straight away.

Roles are self-declared and shown that way; nobody checks them yet.

### Island councils

At `/council`, a council registers with its name, official email, the islands and areas it covers, and a first coordinator (who confirms their phone by SMS code). It gets a reference like `C-1001` and is told to email `COUNCIL_APPROVAL_EMAIL` from its official address. After checking that email, a super admin approves it:

```bash
# On the live site, super admins do this in the admin area, under Councils. From a checkout:
npm run council -- list            # councils and the email each must write from
npm run council -- show C-1001     # places, coordinators, numbers
npm run council -- approve C-1001  # texts the first coordinator a link to the dashboard
npm run council -- reject C-1001
```

Approved councils get a dashboard of requests on their places from the last 7 days, with the details the accepting Hero gets (phone, house or landmark, who is with them). Coordinators can send a request to a chosen Hero on Telegram, put an accepted request back to open, mark it done, close it as a duplicate of another (the person is told by SMS), download a CSV of the last 30 days, add coordinators, and list public **focal point** and **taskforce** numbers, which are shown on the request page of anyone asking for help on their places. Hero phone numbers are never shown to councils.

Coordinators link Telegram by scanning a QR code on the dashboard. Requests nobody accepts in time then go to them; where no council covers a place, they go to `ESCALATION_CHAT_ID` as before. Code in `src/lib/council.ts`, `src/app/api/council` and `src/components/CouncilApp.tsx`.

### Weather alert banner

During a storm, show the official Maldives Meteorological Service alert at the top of every page. Copy the level and wording from the Met Service; never write your own forecast.

```bash
# On the live site, super admins do this in the admin area, under Weather. From a checkout:
npm run alert -- set red "Cyclone expected tonight. Stay indoors and away from the beach." --shelters "Places the island council has opened"
npm run alert -- show
npm run alert -- clear
```

Levels: `white`, `yellow`, `orange`, `red`. On the server, run it as the app user so it writes to the live database (`DATABASE_PATH` in `/etc/ehee/env`). The banner links to the Met Service and the National Disaster Management Authority.

### Locations

Locations are rows in the `areas` table (seeded from `AREAS` in `src/lib/db.ts`). Add an island with:

```sql
INSERT INTO areas (name, sort) VALUES ('Thinadhoo', 7);
```

## Contributing

Contributions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md). Licensed under the [MIT License](LICENSE).
