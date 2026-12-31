// Every private setting the kit knows, and the check each value must pass.
// Used twice: when a value is typed in, and again on the server before it is used.
// Messages here never contain any part of a value.

/**
 * from: "generated" = the kit makes it up, "kit" = the kit gets it from Stripe or Resend,
 * "owner" = only a person can supply it. serverOnly = never handed to the website itself.
 */
export const SETTINGS = {
  SESSION_SECRET: { from: "generated", bytes: 32, required: true, test: /^[0-9a-f]{64}$/ },
  ADMIN_TOKEN: { from: "generated", bytes: 24, required: true, test: /^[0-9a-f]{48}$/ },
  CRON_SECRET: { from: "generated", bytes: 24, required: true, test: /^[0-9a-f]{48}$/ },
  ADMIN_EMAILS: {
    from: "owner",
    required: true,
    visible: true,
    label: "The email you sign in to the site with (commas between several)",
    test: /^[^\s@,]+@[^\s@,]+\.[^\s@,]+(,[^\s@,]+@[^\s@,]+\.[^\s@,]+)*$/,
    hint: "one email address, or several with commas and no spaces",
  },
  STRIPE_WEBHOOK_SECRET: { from: "kit", group: "stripe", required: true, test: /^whsec_[A-Za-z0-9+/=_-]{16,200}$/, prefix: "whsec_" },
  RESEND_API_KEY: { from: "kit", group: "email", required: true, test: /^re_[A-Za-z0-9_]{16,100}$/, prefix: "re_" },
  GOOGLE_OAUTH_CLIENT_ID: {
    from: "owner",
    group: "google",
    label: "Google client ID (press Enter to do this later)",
    test: /^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/,
    hint: "it ends in .apps.googleusercontent.com",
  },
  GOOGLE_OAUTH_CLIENT_SECRET: {
    from: "owner",
    group: "google",
    label: "Google client secret (press Enter to do this later)",
    test: /^GOCSPX-[A-Za-z0-9_-]{20,60}$/,
    prefix: "GOCSPX-",
    hint: "it starts with GOCSPX-",
  },
  GITHUB_READ_TOKEN: {
    from: "owner",
    serverOnly: true,
    label: "GitHub read-only token (only if the site's code is private; otherwise press Enter)",
    test: /^(github_pat_[A-Za-z0-9_]{40,200}|ghp_[A-Za-z0-9]{36,100})$/,
    hint: "it starts with github_pat_",
  },
};

/** Keys used only while setting up. The server is refused these. */
export const SETUP_KEYS = {
  STRIPE_SETUP_KEY: {
    label: "Stripe restricted key with Webhook Endpoints set to Write",
    test: /^rk_(live|test)_[A-Za-z0-9]{16,250}$/,
    prefix: "rk_",
    hint: "it starts with rk_live_ or rk_test_. A full secret key (sk_) is refused on purpose",
  },
  RESEND_MASTER_KEY: {
    label: "Resend key with Full access (asked once for all your sites)",
    test: /^re_[A-Za-z0-9_]{16,100}$/,
    prefix: "re_",
    hint: "it starts with re_",
  },
};

/** Returns { ok, value, note } or { ok: false, problem }. */
export function checkValue(name, raw, spec = SETTINGS[name] ?? SETUP_KEYS[name] ?? {}) {
  let value = String(raw ?? "").trim();
  if (value.length > 1 && /^(["']).*\1$/s.test(value)) value = value.slice(1, -1).trim();
  if (!value) return { ok: false, problem: "empty" };

  // The same key pasted several times into one box: keep one copy.
  let note;
  for (const n of [2, 3, 4, 5]) {
    const parts = value.split(/\s+/);
    const spaced = parts.length === n && parts.every((p) => p === parts[0]);
    const size = value.length / n;
    const joined = spec.prefix && Number.isInteger(size) && value === value.slice(0, size).repeat(n) && value.startsWith(spec.prefix);
    if (spaced || joined) {
      value = spaced ? parts[0] : value.slice(0, size);
      note = `it was pasted ${n} times, so one copy was kept`;
      break;
    }
  }

  if (/[\0-\x1f\x7f]/.test(value)) return { ok: false, problem: "it holds line breaks or hidden characters" };
  if (Buffer.byteLength(value) > 4096) return { ok: false, problem: "it is too long" };
  // Two different keys glued together can still look like one long key. The start may appear by
  // chance inside a real key, so only object when both halves are long enough to be keys.
  const second = spec.prefix && value.startsWith(spec.prefix) ? value.indexOf(spec.prefix, spec.prefix.length) : -1;
  if (second >= 20 && value.length - second >= 20) return { ok: false, problem: "it looks like two keys pasted together" };
  if (spec.test && !spec.test.test(value)) return { ok: false, problem: `it does not look right${spec.hint ? `: ${spec.hint}` : ""}` };
  return { ok: true, value, note };
}

/** One line of a systemd EnvironmentFile. */
export function envLine(name, value) {
  if (!/^[A-Z][A-Z0-9_]*$/.test(name)) throw new Error("bad setting name");
  if (/[\0\r\n]/.test(value)) throw new Error(`${name} holds a line break`);
  return `${name}="${value.replace(/[\\"$`]/g, "\\$&")}"`;
}
