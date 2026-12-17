'use strict';
const os = require('node:os');
const path = require('node:path');

const env = (k, d) => (process.env[k] ? process.env[k] : d);

// Config comes from environment variables only. The editor holds no GitHub token and never talks to GitHub:
// the only secret it reads is the password hash file (AMC_AUTH_FILE).
function loadConfig() {
  const repoDir = env('AMC_REPO_DIR', '/var/lib/amc/repo');
  const c = {
    listen: env('AMC_LISTEN', '127.0.0.1:7090'),
    repoDir,
    authFile: env('AMC_AUTH_FILE', '/etc/amc/auth'),
    checker: env('AMC_CHECKER', '/opt/amc/content_cli'),
    python: env('AMC_PYTHON', 'python3'),
    logFile: env('AMC_LOG', '/var/log/amc/edits.log'),
    publishedFile: env('AMC_PUBLISHED', path.join(path.dirname(repoDir), 'published-ids')),
    origin: env('AMC_ORIGIN', 'https://activemindcraft.com'),
    tmpDir: env('AMC_TMP', os.tmpdir()),
    insecure: process.env.AMC_INSECURE_COOKIE === '1',
    trustXFF: process.env.AMC_TRUST_XFF !== '0',
    loginDelayMs: 500,
  };
  const d = process.env.AMC_LOGIN_DELAY_MS;
  if (d && /^\d+$/.test(d)) c.loginDelayMs = parseInt(d, 10);
  return c;
}

module.exports = { loadConfig };
