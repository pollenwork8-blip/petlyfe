// src/lib/petDays.ts
var PET_DAYS = [
  { md: "02-20", name: "Love Your Pet Day", line: "Give your pet one extra minute today." },
  { md: "03-23", name: "National Puppy Day", line: "The first year sets up the care that follows." },
  { md: "03-28", name: "Respect Your Cat Day", line: "Let the cat choose the pace today." },
  { md: "04-11", name: "National Pet Day", line: "Today is for the pet in your life." },
  { md: "04-30", name: "Adopt a Shelter Pet Day", line: "A shelter pet needs a home every day." },
  { md: "06-04", name: "Hug Your Cat Day", line: "A calm cat is the one that sits with you." },
  { md: "07-31", name: "National Mutt Day", line: "Every mix has a story." },
  { md: "08-08", name: "International Cat Day", line: "Cats need their records too." },
  { md: "08-15", name: "Check the Chip Day", line: "Check the microchip number saved in your pet record." },
  { md: "08-17", name: "Black Cat Appreciation Day", line: "Give the black cat a second look." },
  { md: "08-26", name: "International Dog Day", line: "One walk becomes a habit." },
  { md: "09-28", name: "World Rabies Day", line: "A rabies vaccination protects your pet and your home." },
  { md: "10-04", name: "World Animal Day", line: "One day for every animal." }
];
function petDayOn(date) {
  const md = date.slice(5, 10);
  return PET_DAYS.find((day) => day.md === md) ?? null;
}

// api/push-shared.ts
import webpush from "web-push";
var WINDOW_DAYS = 7;
var saToday = () => new Date(Date.now() + 2 * 60 * 60 * 1e3).toISOString().slice(0, 10);
var addDays = (date, days) => {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
};
var pretty = (date) => {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-ZA", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC"
  });
};
function dueFor(data, today, until) {
  const done = data && typeof data.done === "object" && data.done ? data.done : {};
  const pets = Array.isArray(data?.pets) ? data.pets : [];
  const items = [];
  for (const pet of pets) {
    const name = String(pet?.pet?.name || data?.pet?.name || "Your pet");
    for (const vax of Array.isArray(pet?.vax) ? pet.vax : []) {
      const next = String(vax?.next || "");
      const key = "v" + String(vax?.id ?? "") + "|" + next;
      if (!next || next < today || next > until || done[key]) continue;
      items.push({ key, pet: name, label: String(vax?.name || "Vaccination"), date: next });
    }
    for (const rec of Array.isArray(pet?.rec) ? pet.rec : []) {
      const next = String(rec?.next || "");
      const key = "r" + String(rec?.id ?? "") + "|" + next;
      if (!next || next < today || next > until || done[key]) continue;
      items.push({ key, pet: name, label: String(rec?.type || "Care date"), date: next });
    }
  }
  return items.slice(0, 12);
}
function careMessage(items, today) {
  const pet = items[0]?.pet || "Your pet";
  return {
    title: "PetLyfe",
    body: items.length === 1 ? pet + ": " + items[0].label + " is due " + pretty(items[0].date) : pet + ": " + items.length + " dates are due in the next week",
    tag: "care-" + today
  };
}
function pushReady() {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return false;
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || "mailto:care@petlyfe.co.za",
    publicKey,
    privateKey
  );
  return true;
}
async function sendPush(subs, message) {
  const dead = [];
  let sent = 0;
  let failed = 0;
  let lastStatus = 0;
  const body = JSON.stringify({ ...message, url: "./app" });
  for (const sub of subs) {
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        body
      );
      sent++;
    } catch (error) {
      const status = error?.statusCode ?? 0;
      if (status === 404 || status === 410) {
        dead.push(sub.id);
      } else {
        failed++;
        lastStatus = status;
      }
    }
  }
  return { sent, dead, failed, lastStatus };
}
async function dropDead(base, headers, dead) {
  if (dead.length === 0) return;
  await fetch(base + "/rest/v1/push_subs?id=in.(" + dead.join(",") + ")", {
    method: "DELETE",
    headers
  }).catch(() => void 0);
}

// api/reminders.ts
var SCHEDULE_HOUR_UTC = 5;
var DAY_SCHEDULE = "0 6 * * *";
var DAY_HOUR_UTC = 6;
var APP_URL = "https://www.petlyfe.co.za/app";
var esc = (value) => value.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
function emailHtml(items) {
  const rows = items.map(
    (item) => '<tr><td style="padding:8px 0;border-bottom:1px solid #E8DCC4;font-size:14px;color:#292D29;font-family:Arial,Helvetica,sans-serif;"><strong>' + esc(item.pet) + "</strong> \xB7 " + esc(item.label) + '</td><td style="padding:8px 0;border-bottom:1px solid #E8DCC4;text-align:right;font-size:13px;color:#145C42;white-space:nowrap;font-family:Arial,Helvetica,sans-serif;">' + pretty(item.date) + "</td></tr>"
  ).join("");
  return '<!doctype html><html><body style="margin:0;background:#FBF4E4;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FBF4E4;padding:24px 12px;"><tr><td align="center"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#FFFDF8;border-radius:16px;overflow:hidden;border:1px solid #E8DCC4;"><tr><td style="background:#145C42;padding:18px 22px;color:#FFFDF8;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:bold;">PetLyfe</td></tr><tr><td style="padding:22px;"><p style="margin:0 0 4px;font-family:Arial,Helvetica,sans-serif;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#4E554B;">Coming up</p><h1 style="margin:0 0 14px;font-family:Arial,Helvetica,sans-serif;font-size:20px;color:#292D29;">A date is due in the next week</h1><table role="presentation" width="100%" cellpadding="0" cellspacing="0">' + rows + '</table><p style="margin:18px 0 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.6;color:#4E554B;">Open the app to mark one done, or to change a date. Tick a reminder done and it stops until a new date is added.</p><p style="margin:16px 0 0;"><a href="' + APP_URL + '" style="display:inline-block;background:#145C42;color:#FFFDF8;text-decoration:none;padding:11px 18px;border-radius:10px;font-family:Arial,Helvetica,sans-serif;font-size:13px;font-weight:bold;">Open PetLyfe</a></p><p style="margin:18px 0 0;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:1.6;color:#4E554B;">You get this because email reminders are on and PetLyfe Plus is active. Turn them off in Account \u2192 Notifications.</p></td></tr><tr><td style="padding:14px 22px;background:#F8F1DF;font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#4E554B;">PetLyfe Group (Pty) Ltd \xB7 Gauteng, South Africa</td></tr></table></td></tr></table></body></html>';
}
var inScheduleHour = (now = /* @__PURE__ */ new Date()) => now.getUTCHours() === SCHEDULE_HOUR_UTC;
async function handler(req, res) {
  const schedule = String(req.headers?.["x-vercel-cron-schedule"] ?? "");
  if (schedule === DAY_SCHEDULE) {
    await petDayRun(req, res);
    return;
  }
  await reminderRun(req, res);
}
async function reminderRun(req, res) {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    if (req.headers?.authorization !== "Bearer " + secret) {
      res.status(401).json({ error: "unauthorized" });
      return;
    }
  } else if (!inScheduleHour()) {
    res.status(401).json({
      error: "not the scheduled time",
      schedule: "0 5 * * * UTC",
      hint: "Set CRON_SECRET to allow a call at any time."
    });
    return;
  }
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const resend = process.env.RESEND_API_KEY;
  const from = process.env.REMINDER_FROM;
  const missing = [
    !url && "SUPABASE_URL",
    !key && "SUPABASE_SERVICE_ROLE_KEY",
    !resend && "RESEND_API_KEY",
    !from && "REMINDER_FROM"
  ].filter(Boolean);
  if (missing.length) {
    res.status(500).json({ error: "missing environment variables", missing });
    return;
  }
  const headers = { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" };
  const today = saToday();
  const until = addDays(today, WINDOW_DAYS);
  const report = { checked: 0, mailed: 0, pushed: 0, skipped: 0, failed: 0 };
  try {
    const prefs = await fetch(
      url + "/rest/v1/reminder_prefs?select=user_id,email&enabled=is.true&limit=500",
      { headers }
    );
    if (!prefs.ok) {
      res.status(502).json({ error: "could not read reminder settings", status: prefs.status });
      return;
    }
    const accounts = await prefs.json();
    const mailTo = new Map(accounts.map((row) => [row.user_id, row.email || ""]));
    const plans = await fetch(
      url + "/rest/v1/plus_subs?select=user_id&until=gt." + encodeURIComponent((/* @__PURE__ */ new Date()).toISOString()) + "&limit=2000",
      { headers }
    );
    if (!plans.ok) {
      res.status(502).json({ error: "could not read the paid plans", status: plans.status });
      return;
    }
    const plus = new Set((await plans.json()).map((row) => row.user_id));
    const subRes = await fetch(
      url + "/rest/v1/push_subs?select=id,user_id,endpoint,p256dh,auth&limit=2000",
      { headers }
    );
    const subs = subRes.ok ? await subRes.json() : [];
    const phones = /* @__PURE__ */ new Map();
    for (const sub of subs) {
      const list = phones.get(sub.user_id) ?? [];
      list.push(sub);
      phones.set(sub.user_id, list);
    }
    const canPush = pushReady() && subs.length > 0;
    const dead = [];
    const users = [.../* @__PURE__ */ new Set([...mailTo.keys(), ...phones.keys()])];
    for (const userId of users) {
      report.checked++;
      const stateRes = await fetch(
        url + "/rest/v1/app_state?select=data&user_id=eq." + encodeURIComponent(userId) + "&limit=1",
        { headers }
      );
      if (!stateRes.ok) {
        report.failed++;
        continue;
      }
      const rows = await stateRes.json();
      const items = dueFor(rows[0]?.data, today, until);
      if (items.length === 0) continue;
      const to = mailTo.get(userId) ?? "";
      const userPhones = phones.get(userId) ?? [];
      if (!to && !(canPush && userPhones.length > 0)) continue;
      const claim = await fetch(url + "/rest/v1/reminder_sends?on_conflict=user_id,item_key,sent_on", {
        method: "POST",
        headers: { ...headers, Prefer: "resolution=ignore-duplicates,return=representation" },
        body: JSON.stringify(
          items.map((item) => ({ user_id: userId, item_key: item.key, sent_on: today }))
        )
      });
      if (!claim.ok) {
        report.failed++;
        continue;
      }
      const fresh = await claim.json();
      if (!Array.isArray(fresh) || fresh.length === 0) {
        report.skipped++;
        continue;
      }
      const pet = items[0].pet;
      const subject = pet + ": " + (items.length === 1 ? "a date is due soon" : items.length + " dates are due soon");
      if (to && plus.has(userId)) {
        const sent = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: "Bearer " + resend, "Content-Type": "application/json" },
          body: JSON.stringify({ from, to, subject, html: emailHtml(items) })
        });
        if (sent.ok) report.mailed++;
        else {
          report.failed++;
          console.error("resend failed", sent.status, await sent.text());
        }
      }
      if (canPush && userPhones.length > 0) {
        const result = await sendPush(userPhones, careMessage(items, today));
        report.pushed += result.sent;
        dead.push(...result.dead);
      }
    }
    await dropDead(url, headers, dead);
    res.status(200).json({ ok: true, today, window: until, ...report });
  } catch (error) {
    res.status(500).json({ error: String(error) });
  }
}
async function petDayRun(req, res) {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    if (req.headers?.authorization !== "Bearer " + secret) {
      res.status(401).json({ error: "unauthorized" });
      return;
    }
  } else if ((/* @__PURE__ */ new Date()).getUTCHours() !== DAY_HOUR_UTC) {
    res.status(401).json({
      error: "not the scheduled time",
      schedule: DAY_SCHEDULE + " UTC",
      hint: "Set CRON_SECRET to allow a call at any time."
    });
    return;
  }
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const missing = [!url && "SUPABASE_URL", !key && "SUPABASE_SERVICE_ROLE_KEY"].filter(Boolean);
  if (missing.length) {
    res.status(500).json({ error: "missing environment variables", missing });
    return;
  }
  if (!pushReady()) {
    res.status(500).json({
      error: "missing environment variables",
      missing: ["VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY"]
    });
    return;
  }
  const today = saToday();
  const day = petDayOn(today);
  if (!day) {
    res.status(200).json({ ok: true, today, day: null, phones: 0, pushed: 0, skipped: 0, failed: 0 });
    return;
  }
  const headers = {
    apikey: key,
    Authorization: "Bearer " + key,
    "Content-Type": "application/json"
  };
  const report = { today, day: day.name, phones: 0, pushed: 0, skipped: 0, failed: 0 };
  const dead = [];
  try {
    const subRes = await fetch(
      url + "/rest/v1/push_subs?select=id,user_id,endpoint,p256dh,auth&limit=2000",
      { headers }
    );
    if (!subRes.ok) {
      res.status(502).json({ error: "could not read push phones", status: subRes.status });
      return;
    }
    const subs = await subRes.json();
    report.phones = subs.length;
    const phones = /* @__PURE__ */ new Map();
    for (const sub of subs) {
      const list = phones.get(sub.user_id) ?? [];
      list.push(sub);
      phones.set(sub.user_id, list);
    }
    for (const [userId, userPhones] of phones) {
      const claim = await fetch(
        url + "/rest/v1/reminder_sends?on_conflict=user_id,item_key,sent_on",
        {
          method: "POST",
          headers: { ...headers, Prefer: "resolution=ignore-duplicates,return=representation" },
          body: JSON.stringify([{ user_id: userId, item_key: "day|" + today, sent_on: today }])
        }
      );
      if (!claim.ok) {
        report.failed++;
        continue;
      }
      const fresh = await claim.json();
      if (!Array.isArray(fresh) || fresh.length === 0) {
        report.skipped++;
        continue;
      }
      const result = await sendPush(userPhones, {
        title: "PetLyfe",
        body: day.name + ". " + day.line,
        tag: "day-" + today
      });
      report.pushed += result.sent;
      dead.push(...result.dead);
    }
    await dropDead(url, headers, dead);
    res.status(200).json({ ok: true, ...report });
  } catch (error) {
    res.status(500).json({ error: String(error) });
  }
}
export {
  handler as default
};
