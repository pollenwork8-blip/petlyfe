# PetLyfe email templates

Brand-matched HTML for the two places PetLyfe sends mail: **Supabase Auth** (account emails) and **Resend** (everything else). Each file is a complete HTML document, ready to paste into the message body.

They are generated from one shared layout so the masthead, type and footer cannot drift apart:

```
node scripts/build-emails.mjs
```

Edit the copy and tokens in [`scripts/build-emails.mjs`](../scripts/build-emails.mjs), not the HTML in this folder — regenerating overwrites it.

## Preview

Open [`index.html`](index.html) in a browser — double-clicking works, because each template is embedded in the page. The **Desktop · 600px** and **Phone · 390px** buttons resize every frame to a real viewport, so the phone width triggers the templates' own mobile styles. It is regenerated with the templates and is not part of the deployed site.

Prefer a URL (and working “Open” links)?

```
python3 -m http.server 3000 --directory emails
```

Then open <http://localhost:3000/>.

## What to paste where

### Supabase Auth

Dashboard → **Authentication → Emails** → pick the template → paste the file into the **message body** → set the subject. Keep the merge field exactly as written; Supabase fills it in.

| File | Supabase template | Subject | Merge field |
|---|---|---|---|
| `supabase/confirm-signup.html` | Confirm signup | Confirm your PetLyfe email | `{{ .ConfirmationURL }}` |
| `supabase/magic-link.html` | Magic link | Your PetLyfe sign-in link | `{{ .ConfirmationURL }}` |
| `supabase/reset-password.html` | Reset password | Reset your PetLyfe password | `{{ .ConfirmationURL }}` |
| `supabase/change-email.html` | Change email address | Confirm your new PetLyfe email | `{{ .ConfirmationURL }}`, `{{ .NewEmail }}` |
| `supabase/invite.html` | Invite user | You’re invited to PetLyfe | `{{ .ConfirmationURL }}` |
| `supabase/reauthentication.html` | Reauthentication | Your PetLyfe security code | `{{ .Token }}` |

The six slots are all filled, so no Supabase email can go out in the default unbranded style. If a flow isn’t used (magic link and invites are not in the app today), the branded version is waiting there if it is switched on.

### Resend

**Templates → New template → paste → publish.** `welcome`, `founding`, `waitlist-joined`, `launch-waitlist` and `launch-open` have no variables and can be sent as HTML or as a published template. `tracker-launch` is written for a **Broadcast**: it uses `{{{RESEND_UNSUBSCRIBE_URL}}}`, which Resend only resolves for Audience sends. Sending it as a plain `emails.send` call would leave that tag on the page.

| File | Use | Subject | Variables |
|---|---|---|---|
| `resend/welcome.html` | New account greeting | Welcome to PetLyfe | none |
| `resend/founding.html` | Founding member greeting when the sheet first shows | You’re a PetLyfe Founding member | none |
| `resend/waitlist-joined.html` | Confirmation after joining the tracker waitlist | You’re on the PetLyfe tracker waitlist | none |
| `resend/launch-waitlist.html` | Confirmation after joining the launch waitlist | You are on the PetLyfe launch waitlist | none |
| `resend/launch-open.html` | Sent to the whole launch list at launch | PetLyfe is open | none |
| `resend/seller-signup.html` | Confirmation after a Shop seller signup | We got your PetLyfe Shop seller signup | none |
| `resend/tracker-launch.html` | Broadcast to the waitlist at launch | The PetLyfe tracker is ready | `{{{RESEND_UNSUBSCRIBE_URL}}}` |

Each template opens with a comment naming its slot and subject, and the accent tone it uses. To change a tone, edit its `tone:` line in the generator (`lime`, `sage`, `sand`, `orange` or `rose`) and rerun.

The two launch mails, the Shop seller confirmation, the welcome mail and the Founding member mail are not sent by hand. The site sends them from `api/enquiries.ts`: `launch-waitlist` when someone joins the list, `launch-open` when the launch is opened, `seller-signup` when a seller signs up for the Shop, `welcome` once when a new account is made, and `founding` once when a Founding member first sees the founding sheet. The generator therefore writes those five templates, with their plain-text versions, into `src/lib/launchMail.ts`, `src/lib/launchOpenMail.ts`, `src/lib/sellerMail.ts`, `src/lib/welcomeMail.ts` and `src/lib/foundingMail.ts`. Change the copy in the generator and rerun; never edit those files.

## Brand rules these templates follow

- **Palette:** cream `#F7F7F2` canvas, forest `#145C42` masthead and buttons, ink `#292D29`, muted `#4E554B`, soft green `#E5EDDF` footer, with a lime `#C8F39A` / orange `#F28A3C` / rose `#E8A9B0` stripe under the masthead.
- **Tones:** each email carries one tracker colourway so the set doesn’t read as one flat green — account emails are lime or sage, email changes sand, invites rose, security checks orange. The tone colours the masthead chip, the eyebrow and the left edge of the callout; its soft tint fills the callout.
- **Type:** Bricolage Grotesque headings and Manrope body, loaded with a Google Fonts `@import` in the head (Apple Mail and iOS Mail render them; Gmail and Outlook strip webfonts and use the system fallbacks in each stack, so weights and spacing still hold the brand).
- **Layout:** 600px single column, table-based, inline styles, 15px body copy. Collapses to full width under 620px, and the masthead kicker hides on small screens.
- **Logo:** `https://www.petlyfe.co.za/icons/petlyfe-icon-192.png` — a PNG on purpose, because Gmail and Outlook strip SVG. It is already deployed with the site.
- **Light only:** the head asks clients not to invert colours, so dark-mode previews stay legible rather than half-recoloured.
- **Legal name:** “PetLyfe Group (Pty) Ltd · Gauteng, South Africa” in every footer, exactly as the site uses it.
- **No invented contact details.** There is no support email or phone in these templates because the site still marks those as owner TODOs. Add real details once they exist, in the generator, so every template gets them.
- **Footer links** point at the clean site URLs: `/privacy`, `/terms`, `/tracker`, and `/` for the app.

## Before you send

Send yourself a test from Resend (and trigger one real Supabase confirmation) and open it on a phone. Check that the logo loads, the button lands on the app, and the Gmail app hasn’t clipped the message. The flag for clipping is length: each template is well under Gmail’s 102KB limit.
