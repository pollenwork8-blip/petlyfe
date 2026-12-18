// api/push-shared.ts
import webpush from "web-push";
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

// api/admin.ts
var PLATFORMS = ["ios", "android", "desktop"];
var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
var DATE = /^\d{4}-\d{2}-\d{2}$/;
var env = () => ({
  url: process.env.SUPABASE_URL ?? "",
  service: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
  admin: process.env.ADMIN_KEY ?? ""
});
var headersOf = (service) => ({
  apikey: service,
  Authorization: "Bearer " + service,
  "Content-Type": "application/json"
});
async function count(url, service, path) {
  const response = await fetch(`${url}/rest/v1/${path}`, {
    method: "HEAD",
    headers: { ...headersOf(service), Prefer: "count=exact", Range: "0-0" }
  });
  const total = Number((response.headers.get("content-range") ?? "").split("/")[1]);
  return Number.isFinite(total) ? total : 0;
}
async function rows(url, service, path) {
  const response = await fetch(`${url}/rest/v1/${path}`, { headers: headersOf(service) });
  if (!response.ok) return [];
  const body = await response.json().catch(() => []);
  return Array.isArray(body) ? body : [];
}
async function reportDownload(req, res, url, service) {
  const asked = String(req.body?.platform ?? "");
  if (!PLATFORMS.includes(asked)) {
    res.status(400).json({ error: "platform must be ios, android or desktop" });
    return;
  }
  const response = await fetch(`${url}/rest/v1/app_downloads`, {
    method: "POST",
    headers: { ...headersOf(service), Prefer: "return=minimal" },
    body: JSON.stringify([{ platform: asked }])
  });
  res.status(response.ok ? 204 : response.status).json({ ok: response.ok });
}
async function overview(res, url, service) {
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const stateRows = await rows(url, service, "app_state?select=data&limit=1000");
  const pets = stateRows.reduce((total, row) => {
    const data = row?.data ?? {};
    const list = Array.isArray(data.pets) ? data.pets : [];
    if (list.length) return total + list.length;
    return total + (String(data.pet?.name ?? "").trim() ? 1 : 0);
  }, 0);
  const [usersResponse, phones, plus, pendingListings, newEnquiries, downloads2, events2, launchLeft] = await Promise.all([
    fetch(`${url}/auth/v1/admin/users?per_page=1000`, { headers: headersOf(service) }),
    count(url, service, "push_subs?select=id"),
    count(url, service, "plus_subs?select=user_id&until=gt." + encodeURIComponent(now)),
    count(url, service, "market_listings?select=id&status=eq.pending"),
    count(url, service, "market_enquiries?select=id&status=eq.new"),
    count(url, service, "app_downloads?select=id"),
    count(url, service, "events?select=id"),
    count(url, service, "launch_waitlist?select=id&mailed_at=is.null")
  ]);
  const usersBody = usersResponse.ok ? await usersResponse.json().catch(() => ({})) : {};
  const accounts2 = Array.isArray(usersBody.users) ? usersBody.users.length : 0;
  res.status(200).json({
    accounts: accounts2,
    pets,
    phones,
    plus,
    pendingListings,
    newEnquiries,
    downloads: downloads2,
    events: events2,
    launchLeft
  });
}
async function accounts(res, url, service) {
  const [usersResponse, stateRows, plans, subs] = await Promise.all([
    fetch(`${url}/auth/v1/admin/users?per_page=1000`, { headers: headersOf(service) }),
    rows(url, service, "app_state?select=user_id,data,saved_at&limit=1000"),
    rows(url, service, "plus_subs?select=user_id,until,source&limit=1000"),
    rows(url, service, "push_subs?select=user_id&limit=2000")
  ]);
  if (!usersResponse.ok) {
    res.status(502).json({ error: "could not read the accounts" });
    return;
  }
  const usersBody = await usersResponse.json().catch(() => ({}));
  const users = Array.isArray(usersBody.users) ? usersBody.users : [];
  const state = new Map(stateRows.map((row) => [String(row.user_id), row]));
  const plan = new Map(plans.map((row) => [String(row.user_id), row]));
  const phones = /* @__PURE__ */ new Map();
  for (const row of subs) {
    const id = String(row.user_id ?? "");
    phones.set(id, (phones.get(id) ?? 0) + 1);
  }
  const list = users.map((user) => {
    const id = String(user.id ?? "");
    const saved = state.get(id);
    const data = saved?.data ?? {};
    const acct = data.acct ?? {};
    const pets = Array.isArray(data.pets) ? data.pets : [];
    const names = pets.map((slot) => String(slot?.pet?.name ?? "").trim()).filter(Boolean);
    const address = acct.address ?? {};
    const place = [address.suburb, address.city].filter(Boolean).join(", ");
    return {
      id,
      email: String(user.email ?? ""),
      created: String(user.created_at ?? ""),
      lastSignIn: String(user.last_sign_in_at ?? ""),
      owner: String(acct.owner ?? ""),
      username: String(acct.username ?? ""),
      phone: String(acct.phone ?? ""),
      place,
      pets: names,
      savedAt: String(saved?.saved_at ?? ""),
      plusUntil: String(plan.get(id)?.until ?? ""),
      plusSource: String(plan.get(id)?.source ?? ""),
      pushPhones: phones.get(id) ?? 0
    };
  });
  list.sort((a, b) => b.created.localeCompare(a.created));
  res.status(200).json(list);
}
async function planChange(req, res, url, service) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "method not allowed" });
    return;
  }
  const userId = String(req.body?.userId ?? "");
  if (!UUID.test(userId)) {
    res.status(400).json({ error: "a user id is required" });
    return;
  }
  const headers = headersOf(service);
  if (req.body?.end === true) {
    const response2 = await fetch(`${url}/rest/v1/plus_subs?user_id=eq.${userId}`, {
      method: "DELETE",
      headers: { ...headers, Prefer: "return=minimal" }
    });
    res.status(response2.ok ? 200 : response2.status).json({ ok: response2.ok });
    return;
  }
  const months = Math.min(Math.max(Math.round(Number(req.body?.months ?? 1)), 1), 12);
  const response = await fetch(`${url}/rest/v1/rpc/grant_plus`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      p_user: userId,
      p_months: months,
      p_source: "manual",
      p_reference: null
    })
  });
  const until = await response.json().catch(() => null);
  res.status(response.ok ? 200 : response.status).json({ ok: response.ok, until });
}
async function payments(res, url, service) {
  const list = await rows(
    url,
    service,
    "ozow_payments?select=*&order=created_at.desc&limit=200"
  );
  res.status(200).json(list);
}
async function pushInfo(res, url, service) {
  const [phones, subs] = await Promise.all([
    count(url, service, "push_subs?select=id"),
    rows(url, service, "push_subs?select=user_id&limit=2000")
  ]);
  let ready = false;
  try {
    ready = pushReady();
  } catch {
    ready = false;
  }
  const owners = new Set(subs.map((row) => String(row.user_id ?? "")));
  res.status(200).json({ phones, accounts: owners.size, ready });
}
async function broadcast(req, res, url, service) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "method not allowed" });
    return;
  }
  if (req.body?.confirm !== "SEND") {
    res.status(400).json({ error: 'Send confirm: "SEND" with the message.' });
    return;
  }
  const title = String(req.body?.title ?? "").trim().slice(0, 60);
  const body = String(req.body?.body ?? "").trim().slice(0, 160);
  if (!title || !body) {
    res.status(400).json({ error: "A title and a message are required." });
    return;
  }
  let ready = false;
  try {
    ready = pushReady();
  } catch {
    ready = false;
  }
  if (!ready) {
    res.status(503).json({ error: "push is not set up yet" });
    return;
  }
  const subs = await rows(
    url,
    service,
    "push_subs?select=id,user_id,endpoint,p256dh,auth&limit=1000"
  );
  if (subs.length === 0) {
    res.status(200).json({ sent: 0, failed: 0, dropped: 0, lastStatus: 0 });
    return;
  }
  const result = await sendPush(subs, { title, body, tag: "admin" });
  await dropDead(url, headersOf(service), result.dead);
  res.status(200).json({
    sent: result.sent,
    failed: result.failed,
    dropped: result.dead.length,
    lastStatus: result.lastStatus
  });
}
async function events(req, res, url, service) {
  const headers = headersOf(service);
  if (req.method === "GET") {
    const list = await rows(url, service, "events?select=id,title,event_date,place&order=event_date.asc");
    res.status(200).json(
      list.map((row) => ({
        id: String(row.id ?? ""),
        title: String(row.title ?? ""),
        date: String(row.event_date ?? ""),
        place: String(row.place ?? "")
      }))
    );
    return;
  }
  if (req.method !== "POST") {
    res.status(405).json({ error: "method not allowed" });
    return;
  }
  const action = String(req.body?.action ?? "");
  if (action === "remove") {
    const id2 = String(req.body?.id ?? "");
    if (!id2) {
      res.status(400).json({ error: "an event id is required" });
      return;
    }
    const response2 = await fetch(`${url}/rest/v1/events?id=eq.${encodeURIComponent(id2)}`, {
      method: "DELETE",
      headers: { ...headers, Prefer: "return=minimal" }
    });
    res.status(response2.ok ? 200 : response2.status).json({ ok: response2.ok });
    return;
  }
  const title = String(req.body?.title ?? "").trim().slice(0, 80);
  const date = String(req.body?.date ?? "").trim();
  const place = String(req.body?.place ?? "").trim().slice(0, 80);
  if (!title || !DATE.test(date)) {
    res.status(400).json({ error: "a title and a date are required" });
    return;
  }
  const id = "event-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const response = await fetch(`${url}/rest/v1/events`, {
    method: "POST",
    headers: { ...headers, Prefer: "return=minimal" },
    body: JSON.stringify([{ id, title, event_date: date, place }])
  });
  res.status(response.ok ? 200 : response.status).json({ ok: response.ok, id });
}
async function downloads(res, url, service) {
  const list = await rows(
    url,
    service,
    "app_downloads?select=created_at,platform&order=created_at.desc&limit=1000"
  );
  res.status(200).json(list);
}
async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  const { url, service, admin } = env();
  if (!url || !service) {
    res.status(500).json({
      error: "missing environment variables",
      missing: ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"]
    });
    return;
  }
  const route = String(req.query?.route ?? "");
  if (route === "downloads" && req.method === "POST") {
    await reportDownload(req, res, url, service);
    return;
  }
  if (!admin) {
    res.status(500).json({ error: "ADMIN_KEY is not set" });
    return;
  }
  if (req.headers?.["x-admin-key"] !== admin) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  try {
    if (route === "session") {
      let ready = false;
      try {
        ready = pushReady();
      } catch {
        ready = false;
      }
      res.status(200).json({ ok: true, pushReady: ready });
      return;
    }
    if (route === "overview") {
      await overview(res, url, service);
      return;
    }
    if (route === "accounts") {
      await accounts(res, url, service);
      return;
    }
    if (route === "plan") {
      await planChange(req, res, url, service);
      return;
    }
    if (route === "payments") {
      await payments(res, url, service);
      return;
    }
    if (route === "push") {
      if (req.method === "POST") await broadcast(req, res, url, service);
      else await pushInfo(res, url, service);
      return;
    }
    if (route === "events") {
      await events(req, res, url, service);
      return;
    }
    if (route === "downloads") {
      await downloads(res, url, service);
      return;
    }
    res.status(404).json({ error: "unknown route" });
  } catch (error) {
    console.error("admin route failed", route, error);
    res.status(500).json({ error: "could not reach the database" });
  }
}
export {
  handler as default
};
