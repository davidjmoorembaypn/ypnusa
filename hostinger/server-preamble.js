
// Persistent data lives outside the release directory so deploys never wipe it.
// A real platform env var (if one is ever set) wins over this default.
process.env.LOANPILOT_DATA_DIR =
  process.env.LOANPILOT_DATA_DIR ||
  "/home/u853154979/domains/ypnus.com/app/persistent-data"

// Keep idle connections open for an hour. Apache keeps its connections to this app open and
// reuses them for later visitors, but Node closes an idle one after 5 to 6 seconds by default.
// A request that Apache sent at that same moment was lost, and the visitor got a random
// "502 Proxy Error" (about 1 page load in 1,000, Dec 2026). Only Apache on this server connects
// here, so holding idle connections open is cheap. Next's server.js reads this right below.
process.env.KEEP_ALIVE_TIMEOUT = process.env.KEEP_ALIVE_TIMEOUT || "3600000"

// Stop quickly when a release restarts the app. Node closes idle connections once when it starts to
// stop, but one that was busy at that moment then stays open until its idle limit, and Apache can keep
// sending requests down it. The app refused new visitors for 71 seconds that way on Dec 25, 2026, and
// with the hour set above it would wait until systemd kills it. So keep closing idle ones until done.
;(function () {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- spliced into Next's CommonJS standalone server.js
  var proto = require("http").Server.prototype;
  var close = proto.close;
  proto.close = function () {
    var server = this; // eslint-disable-line @typescript-eslint/no-this-alias -- the timer below needs it
    var result = close.apply(server, arguments);
    var timer = setInterval(function () { server.closeIdleConnections(); }, 200);
    timer.unref();
    server.once("close", function () { clearInterval(timer); });
    return result;
  };
})()

// YPN-ENV-LOADER: Hostinger has no environment-variable screen, so load app/.env
// only when systemd has not already injected the required server settings. On AWS,
// /etc/ypnusa/app.env is root-only and EnvironmentFile= supplies SESSION_SECRET.
// Skipping the Hostinger path prevents an EACCES warning on every AWS start.
if (!process.env.SESSION_SECRET) {
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- spliced into Next's CommonJS standalone server.js
  require("fs").readFileSync("/home/u853154979/domains/ypnus.com/app/.env", "utf8").split(/\r?\n/).forEach(function (l) {
    var m = l.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m || l.trim().charAt(0) === "#") return;
    var v = m[2].replace(/^(["'])(.*)\1$/, "$2");
    if (process.env[m[1]] === undefined || process.env[m[1]] === "") process.env[m[1]] = v;
  });
} catch (e) { console.error("env loader:", e.code || e.message); }
}

