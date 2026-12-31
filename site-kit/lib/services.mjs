// Stripe and Resend, over their public web APIs. No packages needed.

export class ServiceError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function call(http, service, url, { key, method = "GET", json, form } = {}) {
  const headers = { Authorization: `Bearer ${key}`, "User-Agent": "site-kit" };
  let body;
  if (json) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(json);
  } else if (form) {
    headers["Content-Type"] = "application/x-www-form-urlencoded";
    body = new URLSearchParams(form).toString();
  }
  const res = await http(url, { method, headers, body, signal: AbortSignal.timeout(30_000) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // Services sometimes repeat part of the key in an error. Never pass that on.
    const why = String(data?.error?.message ?? data?.message ?? "no reason given").replace(/\b(?:sk|rk|re|whsec)_\S+/g, "[key hidden]");
    throw new ServiceError(`${service} said no (${res.status}): ${why}`, res.status);
  }
  return data;
}

export function stripe(http, key) {
  const go = (path, opts) => call(http, "Stripe", `https://api.stripe.com/v1${path}`, { key, ...opts });
  return {
    /** The account this key belongs to, or null when the key may not read it. */
    async account() {
      try {
        const a = await go("/account");
        return { id: a.id, name: a.settings?.dashboard?.display_name || a.business_profile?.name || "" };
      } catch (e) {
        if (e.status === 403) return null;
        throw e;
      }
    },
    async webhooksFor(url) {
      const found = [];
      let after = "";
      for (;;) {
        const page = await go(`/webhook_endpoints?limit=100${after}`);
        found.push(...page.data.filter((w) => w.url === url));
        if (!page.has_more || !page.data.length) return found;
        after = `&starting_after=${page.data.at(-1).id}`;
      }
    },
    createWebhook(url, events, site) {
      const form = [["url", url], ["description", `${site} (made by site-kit)`], ...events.map((e) => ["enabled_events[]", e])];
      return go("/webhook_endpoints", { method: "POST", form });
    },
    deleteWebhook: (id) => go(`/webhook_endpoints/${id}`, { method: "DELETE" }),
  };
}

export function resend(http, key) {
  const go = (path, opts) => call(http, "Resend", `https://api.resend.com${path}`, { key, ...opts });
  return {
    async domain(name) {
      let after = "";
      for (;;) {
        const page = await go(`/domains?limit=100${after}`);
        const hit = page.data.find((d) => d.name === name);
        if (hit) return go(`/domains/${hit.id}`);
        if (!page.has_more || !page.data.length) return null;
        after = `&after=${page.data.at(-1).id}`;
      }
    },
    createDomain: (name) => go("/domains", { method: "POST", json: { name } }),
    verify: (id) => go(`/domains/${id}/verify`, { method: "POST" }),
    createKey: (name, domainId) => go("/api-keys", { method: "POST", json: { name, permission: "sending_access", domain_id: domainId } }),
    deleteKey: (id) => go(`/api-keys/${id}`, { method: "DELETE" }),
    send: (mail) => go("/emails", { method: "POST", json: mail }),
  };
}
