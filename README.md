# Attendance: punch from your phone, with a location check and selfie

No machine, no box. Staff punch in/out from their phone. It only works if they are at the shop (GPS check) and they take a live selfie. The time comes from the server, so changing the phone clock does nothing. You get an owner-only dashboard with absents, half days, salary deductions and net pay, plus CSV export for Excel.

## How it works

**Staff**
- **Group link (no business number needed):** pin one link in your staff WhatsApp group. Each person opens their personal link once to set up their phone; after that, tapping the group link at work opens their punch screen. The phone checks location, they take a selfie, done.
- **WhatsApp bot (optional):** staff send any message ("in", "hi"…) to your business WhatsApp number. The bot replies with a one-time link that works for 10 minutes. After punching they get "✅ Punched in at 9:58 AM". They never see late, half-day or salary info.

**Owner (only you, password protected)**
- **Today:** who's inside, who's late, who hasn't come.
- **Salary:** monthly table with present / half days / absent / leave used / deduction / net pay, and a click-through for each person's day-by-day view. You can change any day's status (e.g. mark an absence as "Paid off" if you sent them home).
- **Punch log:** every punch with its selfie, distance from the shop and GPS accuracy.
- **Settings:** shop location, radius, rules, holidays.

## The rules (all changeable in Settings)

| Rule | Default |
|---|---|
| Late by more than the grace period | half day (grace 10 min) |
| Arrive after half the shift is over | absent |
| Leave more than 10 min early | half day |
| Forget to punch out | half day (flagged so you can check) |
| No punch on a working day | absent |
| Weekly off / holiday | paid, no punch needed |
| Paid leaves (per person, per month) | cancel absences first; unused leaves don't carry over |
| Paid leaves cancel half-day cuts too | off |
| Per-day rate | monthly salary ÷ days in that month |

**Deduction = (absents − paid leaves used + half days × 0.5) × per-day rate.** Shifts that end after midnight (e.g. 6 PM–2 AM) are handled. In the middle of a month the figures are "so far": today is never counted as absent before the shift ends.

## Run it on your computer

```bash
npm install
npm run dev                     # http://localhost:3000/admin
```

The first visit to `/admin` asks you to set the owner password (stored as a hash in the database). There's no database to set up locally. It uses an embedded Postgres in `./.data`.

To try it with fake staff and a month of punches: `npm run demo`, then `npm run dev:demo`.

Rule tests: `npm test`

> Camera and GPS only work on `https://` or `localhost`. To test on a real phone, deploy it (below) or use a tunnel like `npx localtunnel --port 3000`.

## Put it online (free tier works for 8–9 people)

1. **Code:** push this folder to a GitHub repo.
2. **Hosting:** in [Vercel](https://vercel.com) click **Add New → Project**, import the repo and click **Deploy**. No environment variables are needed.
3. **Database:** in the new project open **Storage → Create Database → Neon** (Free plan; Mumbai or Singapore region) and connect it to the project. This adds `DATABASE_URL` automatically. Then go to **Deployments** and click **Redeploy**. Tables are created on first run.
4. Open `https://your-app.vercel.app/admin` straight away and **set your owner password**. The first person to open it sets it, so do this before sharing any link. Forgot it? Add `ADMIN_PASSWORD` in Vercel's environment variables and redeploy; it then works as a password too.
5. **Settings:** stand inside the shop, tap **Use my current location**, then Save. You can also paste coordinates from Google Maps.
6. **Staff → Add employee:** name, WhatsApp number, salary, in/out time, paid leaves, weekly off.
7. Send each person their personal link (**Send on WhatsApp** button) and ask them to open it once. Then pin the **group link** from the Staff page in your staff WhatsApp group.

Selfies are compressed to about 30–40 KB and deleted after 90 days (configurable), so a free database lasts a long time.

## Connect the WhatsApp bot (optional)

Staff can already punch with their personal links. The bot just lets them start from WhatsApp.

1. Go to [developers.facebook.com](https://developers.facebook.com), create an app of type **Business**, and add the **WhatsApp** product.
2. Add a phone number. It must **not** already be registered on the normal WhatsApp or WhatsApp Business app. A new SIM is easiest.
3. In Business Settings, create a **System User** and generate a permanent token with `whatsapp_business_messaging` permission. That's your `WHATSAPP_TOKEN`.
4. Copy the **Phone number ID** (`WHATSAPP_PHONE_NUMBER_ID`) and the **App secret** from App settings → Basic (`WHATSAPP_APP_SECRET`).
5. Pick any `WHATSAPP_VERIFY_TOKEN`. Add all four to Vercel and redeploy.
6. WhatsApp → Configuration → Webhook: callback URL `https://your-app.vercel.app/api/whatsapp`, verify token = the one you picked. Subscribe to the **messages** field.
7. Send "hi" from a staff member's registered number. They should get a punch link back.

**Cost:** staff message first, so the bot only sends replies inside WhatsApp's free customer-service window. Meta allows 1,000 free service messages per number per month, then charges a small per-message fee in India. At 2 replies per punch, 9 people use roughly 900–1,000 a month, which is about free. Check Meta's current pricing page before you rely on that.

## Anti-cheating, honestly

- **Location:** server-side check against your radius. Weak GPS fixes are rejected.
- **Live selfie:** taken from the front camera, not the gallery. You see it in the log. This is the real deterrent against someone punching for a friend.
- **Phone lock:** each person's account is locked to the first phone they use. Punches from another phone are flagged.
- **One-time links** for WhatsApp, valid for 10 minutes. Personal links can be regenerated if one gets shared.
- **Limits:** someone with a rooted phone and a fake-GPS app can fool any phone-based system. The selfie and the "different phone" flag are what catch that.

Tell staff upfront that their location and a photo are recorded only at the moment they punch.

## Code map

```
src/lib/rules.ts       attendance + salary engine (pure, unit tested in rules.test.ts)
src/lib/data.ts        database access and monthly report
src/lib/punch.ts       punch validation (token, geofence, selfie, device)
src/lib/whatsapp.ts    Cloud API send + webhook signature check
src/app/p/[token]      staff punch page
src/app/admin          owner dashboard (protected by src/middleware.ts)
src/app/api            punch, WhatsApp webhook, CSV export, selfie images
```
