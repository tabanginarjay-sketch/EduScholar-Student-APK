// tests/e2e/mobile-regression.e2e.mjs
// Real headless browser E2E regression suite using isolated ephemeral PostgreSQL + synthetic test scholar.
// Verifies auth, session persistence, Blue Liquid Glass Home UI, floating nav contraction,
// Ask GovServe assistant trigger/drawer, WebAuthn FIDO2 Passkey enrollment + sign-in, and offline mode.

import fs from 'fs';
import path from 'path';
import net from 'net';
import http from 'http';
import crypto from 'crypto';
import { execFileSync, spawn } from 'child_process';
import { createRequire } from 'module';

const ROOT = process.cwd();
const require = createRequire(import.meta.url);
const pg = require(path.join(ROOT, 'backend', 'node_modules', 'pg'));
const { WebSocket } = require(path.join(ROOT, 'backend', 'node_modules', 'ws'));

const { Client } = pg;

function findFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

async function waitForHttp(url, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function findBrowserExecutable() {
  const candidates = [
    process.env.E2E_BROWSER_PATH,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('No Chromium/Edge executable found for E2E tests.');
}

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.events = [];
    this.ready = new Promise((resolve, reject) => {
      this.ws.once('open', resolve);
      this.ws.once('error', reject);
    });
    this.ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method) {
        this.events.push(msg);
      }
    });
  }

  async send(method, params = {}) {
    await this.ready;
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evalExpr(expression, { userGesture = false } = {}) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture,
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description || 'CDP eval exception');
    }
    return res.result?.value;
  }

  close() {
    try {
      this.ws.close();
    } catch {}
  }
}

async function canConnectPostgres({ host, port, user, password }) {
  const c = new Client({
    host,
    port: Number(port),
    user,
    password,
    database: 'postgres',
    connectionTimeoutMillis: 2500,
  });
  try {
    await c.connect();
    await c.query('SELECT 1');
    return true;
  } catch {
    return false;
  } finally {
    await c.end().catch(() => {});
  }
}

async function startIsolatedPostgres() {
  const configuredHost = process.env.DB_HOST || '127.0.0.1';
  if (!['localhost', '127.0.0.1', '::1'].includes(configuredHost)) {
    throw new Error(`SAFETY ABORT: Refusing E2E run against non-local host "${configuredHost}".`);
  }
  const configuredPort = Number(process.env.DB_PORT || 5432);
  const configuredUser = process.env.DB_USER || 'postgres';
  const configuredPassword = process.env.DB_PASSWORD;

  if (
    configuredPassword !== undefined &&
    (await canConnectPostgres({
      host: configuredHost,
      port: configuredPort,
      user: configuredUser,
      password: configuredPassword,
    }))
  ) {
    return {
      host: configuredHost,
      port: configuredPort,
      user: configuredUser,
      password: configuredPassword,
      stop: async () => {},
    };
  }

  const port = await findFreePort();
  const baseTmp = path.join(ROOT, 'backend', '.tmp-pg-e2e');
  fs.mkdirSync(baseTmp, { recursive: true });
  const dataDir = path.join(baseTmp, `pg-${crypto.randomBytes(4).toString('hex')}`);
  const logFile = path.join(baseTmp, `pg-${port}.log`);

  execFileSync(
    'initdb',
    ['-D', dataDir, '-U', 'postgres', '--auth=trust', '--encoding=UTF8', '--no-locale'],
    { stdio: 'pipe' }
  );
  const opts = `-p ${port} -h 127.0.0.1 -c listen_addresses=127.0.0.1 -c fsync=off`;
  execFileSync('pg_ctl', ['-D', dataDir, '-l', logFile, '-o', opts, 'start'], {
    stdio: 'ignore',
  });

  for (let i = 0; i < 25; i++) {
    if (await canConnectPostgres({ host: '127.0.0.1', port, user: 'postgres', password: '' })) {
      break;
    }
    await new Promise((r) => setTimeout(r, 200));
  }

  return {
    host: '127.0.0.1',
    port,
    user: 'postgres',
    password: '',
    stop: async () => {
      try {
        execFileSync('pg_ctl', ['-D', dataDir, '-m', 'immediate', 'stop'], { stdio: 'ignore' });
      } catch {}
      for (let i = 0; i < 5; i++) {
        try {
          fs.rmSync(baseTmp, { recursive: true, force: true });
          break;
        } catch {
          await new Promise((r) => setTimeout(r, 250));
        }
      }
    },
  };
}

async function run() {
  const screenshotDir = process.env.E2E_SCREENSHOT_DIR || '';
  if (screenshotDir) fs.mkdirSync(screenshotDir, { recursive: true });

  console.log('[E2E] Starting isolated PostgreSQL database...');
  const pgCluster = await startIsolatedPostgres();
  const backendPort = await findFreePort();
  const vitePort = await findFreePort();
  const cdpPort = await findFreePort();

  // Set strictly isolated test environment BEFORE requiring backend
  process.env.NODE_ENV = 'test';
  process.env.DB_HOST = pgCluster.host;
  process.env.DB_PORT = String(pgCluster.port);
  process.env.DB_USER = pgCluster.user;
  process.env.DB_PASSWORD = pgCluster.password;
  process.env.TEST_DB_NAME = 'eduscholar_test';
  process.env.JWT_SECRET = 'eduscholar_e2e_test_secret_2026';

  const testDb = require(path.join(ROOT, 'backend', 'tests', 'helpers', 'testDb'));
  const app = require(path.join(ROOT, 'backend', 'index'));

  let httpServer = null;
  let viteProc = null;
  let browserProc = null;
  let cdp = null;
  const createdUserIds = [];
  const browserProfileDir = path.join(ROOT, 'backend', '.tmp-pg-e2e', `edge-${crypto.randomBytes(3).toString('hex')}`);

  try {
    await testDb.ensureIsolatedTestDb();

    // Seed rich synthetic student scenario (isolated test user ONLY)
    const { user: student, password } = await testDb.createTestUser({
      name: 'Elena Reyes',
      emailPrefix: 'e2escholar',
      studentId: 'QCU-2026-8841',
    });
    createdUserIds.push(student.id);

    await testDb.createVerifiedScholarRecord(student, {
      school: 'Quezon City University (QCU)',
      gwa: 1.38,
      units_enrolled: 21,
      grant_amount: 40000,
    });

    await testDb.pool.query(
      `INSERT INTO applications (application_code, user_id, type, program_id, program_name, status, progress, amount, district, barangay, submission_date)
       VALUES ($1, $2, 'Scholarship', 'tertiary-academic', 'QC Tertiary Academic Scholarship', 'Approved', 83, 40000, 'District 5', 'San Bartolome', CURRENT_DATE)`,
      [`APP-E2E-${student.id}`, student.id]
    );
    await testDb.pool.query(
      `INSERT INTO notifications (user_id, title, message, type, is_read, category, link)
       VALUES ($1, 'Document Verification Queued', 'Your COR is queued for QCYDO verification.', 'info', false, 'application_status', '/tracker')`,
      [student.id]
    );
    await testDb.pool.query(
      `INSERT INTO announcements (announcement_code, title, target_group, message, priority, sent_by, status)
       VALUES ($1, 'AY 2026-2027 Renewal Schedule Announced', 'All Scholars', 'Submit updated COR and grades before the term deadline via GovServe Mobile.', 'high', 'QCYDO Secretariat', 'active')`,
      [`ANN-E2E-${Date.now()}`]
    );

    // Seed 3 real Vault files (Official Award Certificate, Uploaded PDF, and Uploaded Image) to verify Document Viewer
    const samplePdfRaw = `%PDF-1.4\n1 0 obj<< /Type /Catalog /Pages 2 0 R >>endobj\n2 0 obj<< /Type /Pages /Kids [3 0 R] /Count 1 >>endobj\n3 0 obj<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 180] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>endobj\n4 0 obj<< /Length 58 >>stream\nBT /F1 14 Tf 24 110 Td (QCYDO Verified COR Document) Tj ET\nendstream\nendobj\n5 0 obj<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>endobj\nxref\n0 6\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \n0000000241 00000 n \n0000000349 00000 n \ntrailer<< /Size 6 /Root 1 0 R >>\nstartxref\n419\n%%EOF`;
    const samplePdfDataUrl = `data:application/pdf;base64,${Buffer.from(samplePdfRaw, 'utf8').toString('base64')}`;
    const sampleImgBytes = fs.readFileSync(path.join(ROOT, 'mobile', 'public', 'media', 'program-tertiary.jpg'));
    const sampleImgDataUrl = `data:image/jpeg;base64,${sampleImgBytes.toString('base64')}`;

    await testDb.pool.query(
      `INSERT INTO documents (user_id, name, category, upload_date, status, size, file_path, file_data, mime_type)
       VALUES
         ($1, 'Official_Scholar_Award_Certificate_QCYDO-2026-8841.pdf', 'award_certificate', CURRENT_DATE, 'verified', '124.5 KB', '/certificates/QCYDO-2026-8841.pdf', NULL, 'application/pdf'),
         ($1, 'COR_AY2026_1stSem.pdf', 'Certificate of Registration (COR)', CURRENT_DATE, 'pending', '111 KB', '/uploads/COR_AY2026_1stSem.pdf', $2, 'application/pdf'),
         ($1, 'QCitizen_School_ID.png', 'Valid School ID / Resident ID', CURRENT_DATE, 'verified', '64 KB', '/uploads/QCitizen_School_ID.png', $3, 'image/jpeg')`,
      [student.id, samplePdfDataUrl, sampleImgDataUrl]
    );

    httpServer = http.createServer(app);
    await new Promise((resolve) => httpServer.listen(backendPort, '127.0.0.1', resolve));
    console.log(`[E2E] Isolated backend listening on 127.0.0.1:${backendPort}`);

    const viteBin = path.join(ROOT, 'mobile', 'node_modules', 'vite', 'bin', 'vite.js');
    viteProc = spawn(
      process.execPath,
      [viteBin, '--host', '127.0.0.1', '--port', String(vitePort), '--strictPort'],
      {
        cwd: path.join(ROOT, 'mobile'),
        env: {
          ...process.env,
          VITE_BACKEND_PROXY_TARGET: `http://127.0.0.1:${backendPort}`,
        },
        stdio: 'pipe',
      }
    );

    const origin = `http://localhost:${vitePort}`;
    await waitForHttp(`http://127.0.0.1:${vitePort}/login`);
    console.log(`[E2E] Mobile Vite server ready on ${origin}`);

    const browserExe = findBrowserExecutable();
    fs.mkdirSync(browserProfileDir, { recursive: true });
    browserProc = spawn(
      browserExe,
      [
        '--headless=new',
        '--disable-gpu',
        '--no-first-run',
        '--no-default-browser-check',
        `--remote-debugging-port=${cdpPort}`,
        `--user-data-dir=${browserProfileDir}`,
        '--window-size=430,900',
        `${origin}/login`,
      ],
      { stdio: 'ignore' }
    );

    await waitForHttp(`http://127.0.0.1:${cdpPort}/json/version`);
    const targets = await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json();
    const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
    cdp = new CDPClient(pageTarget.webSocketDebuggerUrl);

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Network.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    });

    const pageErrors = [];
    cdp.ws.on('message', (raw) => {
      const m = JSON.parse(raw.toString());
      if (m.method === 'Runtime.exceptionThrown') {
        pageErrors.push(m.params?.exceptionDetails?.text || 'Uncaught exception');
      }
    });

    // Enable Virtual CTAP2 Platform Authenticator for Passkey test
    await cdp.send('WebAuthn.enable', { enableUI: false });
    await cdp.send('WebAuthn.addVirtualAuthenticator', {
      options: {
        protocol: 'ctap2',
        transport: 'internal',
        hasResidentKey: true,
        hasUserVerification: true,
        isUserVerified: true,
      },
    });

    // Wait for /login page to settle (retry once if Vite triggers initial dep-optimize reload)
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        await cdp.evalExpr(`
          new Promise((resolve) => {
            const check = () => document.querySelector('#login-email') ? resolve(true) : setTimeout(check, 80);
            check();
          })
        `);
        break;
      } catch (err) {
        const msg = String(err.message);
        if (
          (!msg.includes('Execution context was destroyed') &&
            !msg.includes('Inspected target navigated or closed')) ||
          attempt === 4
        ) {
          throw err;
        }
        await new Promise((r) => setTimeout(r, 400));
      }
    }

    // Verify cold-launch splash screen renders & transitions cleanly in Light Mode
    if (screenshotDir) {
      await cdp.evalExpr(`sessionStorage.removeItem('eduscholar_launch_splash_v1'); window.__preSplashReload = true;`);
      await cdp.send('Page.reload', { ignoreCache: false });
      let splashAppearedLight = false;
      const tLight = Date.now();
      while (Date.now() - tLight < 7000) {
        try {
          const hit = await cdp.evalExpr(`window.__preSplashReload === undefined && Boolean(document.querySelector('[data-testid="app-launch-splash"]'))`);
          if (hit) {
            splashAppearedLight = true;
            break;
          }
        } catch {
          // ignore transient navigation context errors during reload
        }
        await new Promise((r) => setTimeout(r, 60));
      }
      if (!splashAppearedLight) {
        throw new Error('Light Mode cold-launch splash screen did not render on reload');
      }
      await new Promise((r) => setTimeout(r, 420));
      const sSplashLight = await cdp.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(screenshotDir, 'launch_splash_light.png'), Buffer.from(sSplashLight.data, 'base64'));
    }

    // Wait for cold-launch splash to finish dismissing so Login screen is fully revealed
    await cdp.evalExpr(`
      new Promise((resolve, reject) => {
        const t0 = Date.now();
        const check = () => {
          if (!document.querySelector('[data-testid="app-launch-splash"]') && document.querySelector('#login-email')) {
            return resolve(true);
          }
          if (Date.now() - t0 > 6000) return reject(new Error('Cold-launch splash did not dismiss cleanly'));
          setTimeout(check, 80);
        };
        check();
      })
    `);

    // Assert unauthenticated redirect on /home
    await cdp.send('Page.navigate', { url: `${origin}/home` });
    const redirectedPath = await cdp.evalExpr(`
      new Promise((resolve) => {
        const t0 = Date.now();
        const check = () => {
          const p = window.location.pathname;
          if (p === '/login' || p === '/welcome') return resolve(p);
          if (Date.now() - t0 > 8000) return resolve(p);
          setTimeout(check, 80);
        };
        check();
      })
    `);
    if (redirectedPath !== '/login' && redirectedPath !== '/welcome') {
      throw new Error(`Expected unauthenticated /home redirect, got ${redirectedPath}`);
    }
    if (redirectedPath === '/welcome') {
      await cdp.send('Page.navigate', { url: `${origin}/login` });
    }
    await cdp.evalExpr(`
      new Promise((resolve, reject) => {
        const t0 = Date.now();
        const check = () => {
          if (document.querySelector('#login-email')) return resolve(true);
          if (Date.now() - t0 > 10000) return reject(new Error('Login form did not mount on /login'));
          setTimeout(check, 80);
        };
        check();
      })
    `);

    // Screenshot 0: Fresh Login screen (Light Mode — verify NO Quick Login / Biometrics / MPIN, NO header theme/refresh controls & responsive widths 360/390/430)
    const loginFreshAudit = await cdp.evalExpr(`({
      hasHeaderThemeToggle: Boolean(document.querySelector('header button[aria-label*="dark mode" i], header button[aria-label*="light mode" i]')),
      hasHeaderRefresh: Boolean(document.querySelector('header button[aria-label*="refresh" i]')),
      hasQuickLoginHeading: /Quick Login/i.test(document.body.innerText),
      hasBiometricsBtn: Boolean(Array.from(document.querySelectorAll('button')).find((b) => /Biometrics Login|Sign in with (Fingerprint|Face ID|Touch ID|Passkey)/i.test((b.innerText || '') + ' ' + (b.getAttribute('aria-label') || '')))),
      hasMpinBtn: Boolean(document.querySelector('button[aria-label="MPIN Login"]')),
      hasQrBtn: Boolean(Array.from(document.querySelectorAll('button')).find((b) => /Scan Scholar ID QR/i.test(b.innerText))),
      hasRegisterLink: Boolean(Array.from(document.querySelectorAll('a')).find((a) => /Create Student Account/i.test(a.innerText))),
      themeColor: document.querySelector('meta[name="theme-color"]')?.getAttribute('content') || '',
    })`);
    if (
      loginFreshAudit.hasHeaderThemeToggle ||
      loginFreshAudit.hasHeaderRefresh ||
      loginFreshAudit.hasQuickLoginHeading ||
      loginFreshAudit.hasBiometricsBtn ||
      loginFreshAudit.hasMpinBtn ||
      !loginFreshAudit.hasQrBtn ||
      !loginFreshAudit.hasRegisterLink
    ) {
      throw new Error('Fresh Login screen failed clean-state audit: ' + JSON.stringify(loginFreshAudit));
    }
    for (const width of [360, 390, 430]) {
      await cdp.send('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 2, mobile: true });
      await new Promise((r) => setTimeout(r, 250));
      const ovLogin = await cdp.evalExpr(`document.documentElement.scrollWidth - document.documentElement.clientWidth`);
      if (ovLogin > 2) throw new Error(`Horizontal overflow on /login at ${width}px: ${ovLogin}px`);
    }
    // Verify ZERO vertical scroll on /login across compact (360x640) & standard (390x844) phones
    for (const vp of [
      { w: 360, h: 640, shot: 'login_compact_360x640.png' },
      { w: 390, h: 844, shot: 'login_light_mobile.png' },
    ]) {
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: vp.w, height: vp.h, deviceScaleFactor: 2, mobile: true });
      await new Promise((r) => setTimeout(r, 300));
      const loginScroll = await cdp.evalExpr(`(() => {
        const root = document.querySelector('[data-testid="login-screen-root"]');
        return root ? { diff: root.scrollHeight - root.clientHeight, sh: root.scrollHeight, ch: root.clientHeight } : null;
      })()`);
      if (!loginScroll || loginScroll.diff > 4) {
        throw new Error(`Sign In (/login) required vertical scroll at ${vp.w}x${vp.h}: ${JSON.stringify(loginScroll)}`);
      }
      if (screenshotDir && vp.shot) {
        const sLogin = await cdp.send('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(path.join(screenshotDir, vp.shot), Buffer.from(sLogin.data, 'base64'));
      }
    }

    // Verify Sign Up (/register) fits with ZERO vertical scroll on compact (360x640) & standard (390x844) phones
    await cdp.evalExpr(`Array.from(document.querySelectorAll('a')).find((a) => /Create Student Account/i.test(a.innerText))?.click()`);
    await cdp.evalExpr(`
      new Promise((resolve, reject) => {
        const t0 = Date.now();
        const check = () => {
          if (window.location.pathname === '/register' && document.querySelector('[data-testid="register-screen-root"]')) return resolve(true);
          if (Date.now() - t0 > 6000) return reject(new Error('Register screen did not mount'));
          setTimeout(check, 80);
        };
        check();
      })
    `);
    for (const vp of [
      { w: 390, h: 844, shot: 'register_mobile_390.png' },
      { w: 360, h: 640, shot: 'register_compact_360x640.png' },
    ]) {
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: vp.w, height: vp.h, deviceScaleFactor: 2, mobile: true });
      await new Promise((r) => setTimeout(r, 300));
      const regScroll = await cdp.evalExpr(`(() => {
        const root = document.querySelector('[data-testid="register-screen-root"]');
        const signInLink = Array.from(document.querySelectorAll('a')).find((a) => /^\\s*Sign In\\s*$/i.test(a.innerText));
        const linkBottom = signInLink ? Math.round(signInLink.getBoundingClientRect().bottom) : -1;
        return root ? {
          diff: root.scrollHeight - root.clientHeight,
          ovX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          sh: root.scrollHeight,
          ch: root.clientHeight,
          linkBottom,
          vpH: window.innerHeight,
        } : null;
      })()`);
      if (!regScroll || regScroll.diff > 2 || regScroll.ovX > 2 || regScroll.linkBottom > regScroll.vpH) {
        throw new Error(`Sign Up (/register) overflowed viewport at ${vp.w}x${vp.h}: ${JSON.stringify(regScroll)}`);
      }
      if (screenshotDir && vp.shot) {
        const sReg = await cdp.send('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(path.join(screenshotDir, vp.shot), Buffer.from(sReg.data, 'base64'));
      }
    }
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await cdp.evalExpr(`document.querySelector('header button[aria-label="Go back"]')?.click()`);
    await cdp.evalExpr(`
      new Promise((resolve, reject) => {
        const t0 = Date.now();
        const check = () => {
          if (window.location.pathname === '/login' && document.querySelector('#login-email')) return resolve(true);
          if (Date.now() - t0 > 6000) return reject(new Error('Back from /register did not return to /login'));
          setTimeout(check, 80);
        };
        check();
      })
    `);

    // Login using React synthetic credentials (wait for React state flush before submit)
    testDb.clearSentEmails();
    await cdp.evalExpr(`
      new Promise((resolve) => {
        const setVal = (el, v) => {
          const d = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
          d.set.call(el, v);
          el.dispatchEvent(new Event('input', { bubbles: true }));
        };
        setVal(document.querySelector('#login-email'), ${JSON.stringify(student.email)});
        setVal(document.querySelector('#login-password'), ${JSON.stringify(password)});
        setTimeout(() => {
          document.querySelector('form button[type="submit"]').click();
          resolve(true);
        }, 120);
      })
    `);

    // Wait for either direct /home navigation OR the 6-digit OTP verification step
    const authStage = await cdp.evalExpr(`
      new Promise((resolve, reject) => {
        const t0 = Date.now();
        const check = () => {
          if (window.location.pathname === '/home') return resolve('home');
          if (document.querySelector('input[inputmode="numeric"]')) return resolve('otp');
          const errEl = document.querySelector('.text-rose-700');
          if (errEl && errEl.textContent) return reject(new Error('Login error UI: ' + errEl.textContent));
          if (Date.now() - t0 > 12000) return reject(new Error('Timed out after login submit on ' + window.location.pathname));
          setTimeout(check, 100);
        };
        check();
      })
    `);

    if (authStage === 'otp') {
      const otpMail = testDb.sentEmails.find((e) => e.type === 'sendOtpEmail');
      if (!otpMail) throw new Error('Expected sendOtpEmail mock call when OTP step appeared');
      const otpCode = otpMail.args?.[0]?.otpCode;
      if (!otpCode) throw new Error('Expected otpCode inside sendOtpEmail mock call');
      await cdp.evalExpr(`
        new Promise((resolve) => {
          const first = document.querySelector('input[inputmode="numeric"]');
          const d = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
          d.set.call(first, ${JSON.stringify(otpCode)});
          first.dispatchEvent(new Event('input', { bubbles: true }));
          setTimeout(() => {
            const btn = document.querySelector('form button[type="submit"]');
            if (btn) btn.click();
            resolve(true);
          }, 120);
        })
      `);
    }

    // Wait for /home
    await cdp.evalExpr(`
      new Promise((resolve, reject) => {
        const t0 = Date.now();
        const check = () => {
          if (window.location.pathname === '/home' && document.body?.innerText?.includes('Elena')) return resolve(true);
          const errEl = document.querySelector('.text-rose-700');
          if (errEl && errEl.textContent) return reject(new Error('Post-OTP login error: ' + errEl.textContent));
          if (Date.now() - t0 > 12000) return reject(new Error('Timed out waiting for /home: ' + window.location.pathname));
          setTimeout(check, 100);
        };
        check();
      })
    `);
    await new Promise((r) => setTimeout(r, 4500));

    // Check horizontal overflow
    const overflowLight = await cdp.evalExpr(`document.documentElement.scrollWidth - document.documentElement.clientWidth`);
    if (overflowLight > 2) throw new Error(`Horizontal overflow detected in Light Mode: ${overflowLight}px`);

    // Verify GPU-composited living motion animations on Aurora Header, Circular Progress Ring, and 8-Stage Conduit
    const motionAudit = await cdp.evalExpr(`(() => {
      const hdr = document.querySelector('[data-testid="home-aurora-header"]');
      const skyOrb = hdr?.querySelector('.hero-orb-sky');
      const goldOrb = hdr?.querySelector('.hero-orb-gold');
      const ring = document.querySelector('[data-testid="home-progress-ring"]');
      const ringHalo = ring?.querySelector('.ring-halo-breathe');
      const stageTrack = document.querySelector('[data-testid="home-stage-track"]');
      const stageCompleted = stageTrack?.querySelector('.stage-bar-completed');
      return {
        hasHeader: Boolean(hdr),
        skyOrbAnim: skyOrb ? getComputedStyle(skyOrb).animationName : 'missing',
        goldOrbAnim: goldOrb ? getComputedStyle(goldOrb).animationName : 'missing',
        ringHaloAnim: ringHalo ? getComputedStyle(ringHalo).animationName : 'missing',
        stageWaveAnim: stageTrack ? getComputedStyle(stageTrack, '::after').animationName : 'missing',
        hasStageCompleted: Boolean(stageCompleted),
      };
    })()`);
    if (
      !motionAudit.hasHeader ||
      !String(motionAudit.skyOrbAnim).includes('heroOrbDriftA') ||
      !String(motionAudit.goldOrbAnim).includes('heroOrbDriftB') ||
      !String(motionAudit.ringHaloAnim).includes('ringHaloBreathe') ||
      !String(motionAudit.stageWaveAnim).includes('stageWaveSheen') ||
      !motionAudit.hasStageCompleted
    ) {
      throw new Error('Expected living Home motion animations to be active: ' + JSON.stringify(motionAudit));
    }

    // Screenshot 1: Light Mode Home (Mobile 390x844, concise collapsed summary + Expanded state + 360px & 430px widths)
    if (screenshotDir) {
      const s1 = await cdp.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(screenshotDir, 'summary_390_light.png'), Buffer.from(s1.data, 'base64'));

      // Expand Academic & status details drawer cleanly and verify overflow
      await cdp.evalExpr(`document.querySelector('section[aria-label="Scholarship Summary"] button[aria-expanded]')?.click()`);
      await new Promise((r) => setTimeout(r, 400));
      const sExp = await cdp.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(screenshotDir, 'summary_390_expanded.png'), Buffer.from(sExp.data, 'base64'));

      // Collapse back to default concise view
      await cdp.evalExpr(`document.querySelector('section[aria-label="Scholarship Summary"] button[aria-expanded]')?.click()`);
      await new Promise((r) => setTimeout(r, 350));

      // Verify 360px small phone width
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: 360, height: 800, deviceScaleFactor: 2, mobile: true });
      await new Promise((r) => setTimeout(r, 300));
      const ov360 = await cdp.evalExpr(`document.documentElement.scrollWidth - document.documentElement.clientWidth`);
      if (ov360 > 2) throw new Error(`Horizontal overflow at 360px: ${ov360}px`);
      const s360 = await cdp.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(screenshotDir, 'summary_360_light.png'), Buffer.from(s360.data, 'base64'));

      // Verify 430px wide phone width
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: 430, height: 932, deviceScaleFactor: 2, mobile: true });
      await new Promise((r) => setTimeout(r, 300));
      const ov430 = await cdp.evalExpr(`document.documentElement.scrollWidth - document.documentElement.clientWidth`);
      if (ov430 > 2) throw new Error(`Horizontal overflow at 430px: ${ov430}px`);
      const s430 = await cdp.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(screenshotDir, 'summary_430_light.png'), Buffer.from(s430.data, 'base64'));

      // Restore 390px baseline
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
      await new Promise((r) => setTimeout(r, 250));
    }

    // Also scroll mid-page in Light Mode to verify Quick Services badges & Bursaries/Work-Study Bento Showcase
    if (screenshotDir) {
      await cdp.evalExpr(`window.scrollTo(0, 420); window.dispatchEvent(new Event('scroll'));`);
      await new Promise((r) => setTimeout(r, 400));
      const sMid = await cdp.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(screenshotDir, 'home_services_mobile.png'), Buffer.from(sMid.data, 'base64'));

      // Verify Bursaries & Work-Study showcase renders & switches smoothly between Bursaries and Work-Study
      const hasBursariesSection = await cdp.evalExpr(`Boolean(document.querySelector('section[aria-label="Bursaries and Work-Study"]'))`);
      if (!hasBursariesSection) {
        throw new Error('Expected Bursaries & Work-Study showcase section on Mobile Home');
      }
      await cdp.evalExpr(`document.querySelector('section[aria-label="Bursaries and Work-Study"]')?.scrollIntoView({ behavior: 'instant', block: 'center' })`);
      await new Promise((r) => setTimeout(r, 650));
      const homeBurVids = await cdp.evalExpr(`document.querySelectorAll('section[aria-label="Bursaries and Work-Study"] video[poster*="/media/videos/bursary-"]').length`);
      if (homeBurVids < 3) {
        throw new Error(`Expected >= 3 Bursary motion banners on Home, found ${homeBurVids}`);
      }
      const sBur = await cdp.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(screenshotDir, 'home_bursaries_bento.png'), Buffer.from(sBur.data, 'base64'));

      await cdp.evalExpr(`Array.from(document.querySelectorAll('section[aria-label="Bursaries and Work-Study"] button')).find((b) => /Work-Study/i.test(b.innerText))?.click()`);
      await new Promise((r) => setTimeout(r, 650));
      const homeWsVids = await cdp.evalExpr(`document.querySelectorAll('section[aria-label="Bursaries and Work-Study"] video[poster*="/media/videos/ws-"]').length`);
      if (homeWsVids < 3) {
        throw new Error(`Expected >= 3 Work-Study motion banners on Home, found ${homeWsVids}`);
      }
      const sWs = await cdp.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(screenshotDir, 'home_workstudy_bento.png'), Buffer.from(sWs.data, 'base64'));

      await cdp.evalExpr(`window.scrollTo(0, 0); window.dispatchEvent(new Event('scroll'));`);
      await new Promise((r) => setTimeout(r, 350));
    }

    // Verify floating 3D Toga Ask GovServe Orb, open it, ask a live question, and verify real DB-backed reply
    await cdp.evalExpr(`document.querySelector('button[aria-label="Open Ask GovServe Assistant"]').click()`);
    await new Promise((r) => setTimeout(r, 450));
    const askOpenCheck = await cdp.evalExpr(`({
      hasDialog: Boolean(document.querySelector('[data-testid="ask-govserve-dialog"]')),
      text: document.body?.innerText || '',
    })`);
    if (!askOpenCheck.hasDialog || !/Live Gemini AI|GovServe Assistant|Live Scholar AI/i.test(askOpenCheck.text)) {
      throw new Error('Ask GovServe live assistant dialog did not open with status badge.');
    }
    // Send a live question via the input box and verify it returns Elena's real PostgreSQL scholarship data
    await cdp.evalExpr(`(() => {
      const inp = document.querySelector('input[aria-label="Ask GovServe a question"]');
      const d = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
      d.set.call(inp, 'What is my application status?');
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await new Promise((r) => setTimeout(r, 120));
    await cdp.evalExpr(`document.querySelector('button[aria-label="Send message to Ask GovServe"]')?.click()`);
    const liveReplyOk = await cdp.evalExpr(`
      new Promise((resolve) => {
        const t0 = Date.now();
        const check = () => {
          const txt = document.body?.innerText || '';
          if (txt.includes('QC Tertiary Academic Scholarship') && txt.includes('40,000') && txt.includes('Open 6-Stage Tracker')) {
            return resolve(true);
          }
          if (Date.now() - t0 > 8000) return resolve(false);
          setTimeout(check, 100);
        };
        check();
      })
    `);
    if (!liveReplyOk) {
      throw new Error('Ask GovServe did not return Elena live scholarship data from /api/assistant/ask');
    }
    if (screenshotDir) {
      const sAsk = await cdp.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(screenshotDir, 'home_ask_govserve.png'), Buffer.from(sAsk.data, 'base64'));
    }
    await cdp.evalExpr(`document.querySelector('button[aria-label="Close Ask GovServe"]').click()`);
    await new Promise((r) => setTimeout(r, 350));

    // Verify 3D Toga Orb can be dragged to the left edge and snaps cleanly
    const orbDragResult = await cdp.evalExpr(`(() => {
      const btn = document.querySelector('[data-testid="ask-govserve-orb"]');
      if (!btn) return null;
      const before = btn.getBoundingClientRect();
      btn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1, button: 0, clientX: before.left + 20, clientY: before.top + 20 }));
      btn.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 1, button: 0, clientX: 36, clientY: 260 }));
      btn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1, button: 0, clientX: 36, clientY: 260 }));
      return { beforeLeft: Math.round(before.left), saved: localStorage.getItem('eduscholar_toga_orb_pos_v1') };
    })()`);
    if (!orbDragResult || !String(orbDragResult.saved || '').includes('"side":"left"')) {
      throw new Error('3D Toga Orb drag + left-edge snap did not persist: ' + JSON.stringify(orbDragResult));
    }
    // Reset to right side for consistent screenshot alignment
    await cdp.evalExpr(`localStorage.setItem('eduscholar_toga_orb_pos_v1', JSON.stringify({ side: 'right', yRatio: 0.96 }))`);

    // Assert Home header has NO refresh button and NO dark mode toggle
    const homeHeaderAudit = await cdp.evalExpr(`({
      hasHeaderThemeToggle: Boolean(document.querySelector('header button[aria-label*="dark mode" i], header button[aria-label*="light mode" i]')),
      hasHeaderRefresh: Boolean(document.querySelector('header button[aria-label*="refresh" i]')),
    })`);
    if (homeHeaderAudit.hasHeaderThemeToggle || homeHeaderAudit.hasHeaderRefresh) {
      throw new Error('Home header must not contain refresh or theme toggle buttons: ' + JSON.stringify(homeHeaderAudit));
    }

    // Helper to switch theme via Settings -> Appearance (System Default / Light Mode / Dark Mode)
    const setThemeViaSettings = async (labelPattern, captureSettingsAs) => {
      await cdp.send('Page.navigate', { url: `${origin}/settings` });
      await cdp.evalExpr(`
        new Promise((resolve, reject) => {
          const t0 = Date.now();
          const check = () => {
            const r = Array.from(document.querySelectorAll('button[role="radio"]')).find((b) => /${labelPattern}/i.test(b.innerText));
            if (r) {
              r.click();
              return resolve(true);
            }
            if (Date.now() - t0 > 8000) return reject(new Error('Theme option ${labelPattern} not found in Settings'));
            setTimeout(check, 80);
          };
          check();
        })
      `);
      await new Promise((r) => setTimeout(r, 400));
      if (screenshotDir && captureSettingsAs) {
        await cdp.evalExpr(`(() => {
          const h = Array.from(document.querySelectorAll('h2')).find((el) => /Appearance/i.test(el.textContent || ''));
          h?.scrollIntoView({ behavior: 'instant', block: 'center' });
        })()`);
        await new Promise((r) => setTimeout(r, 300));
        const sSet = await cdp.send('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(path.join(screenshotDir, captureSettingsAs), Buffer.from(sSet.data, 'base64'));
      }
    };

    // Capture Light Settings -> Appearance, then switch to Dark Mode via Settings
    await setThemeViaSettings('Light Mode', 'settings_light_390.png');
    await setThemeViaSettings('Dark Mode', 'settings_dark_390.png');
    const darkMeta = await cdp.evalExpr(`({
      isDark: document.documentElement.classList.contains('dark'),
      saved: localStorage.getItem('eduscholar_mobile_theme'),
      themeColor: document.querySelector('meta[name="theme-color"]')?.getAttribute('content') || '',
    })`);
    if (!darkMeta.isDark || darkMeta.saved !== 'dark' || !['#060D1C', '#061126'].includes(darkMeta.themeColor.toUpperCase())) {
      throw new Error('Dark Mode selection in Settings did not apply/persist cleanly: ' + JSON.stringify(darkMeta));
    }

    // Navigate back to Home in Dark Mode & capture Dark Mode Home screenshot
    await cdp.send('Page.navigate', { url: `${origin}/home` });
    await cdp.evalExpr(`
      new Promise((resolve, reject) => {
        const t0 = Date.now();
        const check = () => {
          if (window.location.pathname === '/home' && document.body?.innerText?.includes('QC Tertiary Academic Scholarship')) return resolve(true);
          if (Date.now() - t0 > 10000) return reject(new Error('Home did not render in Dark Mode'));
          setTimeout(check, 80);
        };
        check();
      })
    `);
    await new Promise((r) => setTimeout(r, 450));
    if (screenshotDir) {
      const sDark = await cdp.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(screenshotDir, 'summary_390_dark.png'), Buffer.from(sDark.data, 'base64'));
    }

    // Verify scroll dock contraction
    await cdp.evalExpr(`window.scrollTo(0, 320); window.dispatchEvent(new Event('scroll'));`);
    await new Promise((r) => setTimeout(r, 350));
    const navContracted = await cdp.evalExpr(`document.querySelector('nav[aria-label="Primary student navigation"]')?.getAttribute('data-nav-hidden')`);
    if (navContracted !== 'true') {
      throw new Error(`Expected floating nav to contract on scroll down (data-nav-hidden=true), got ${navContracted}`);
    }
    if (screenshotDir) {
      const sScrolled = await cdp.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(screenshotDir, 'home_dark_scrolled.png'), Buffer.from(sScrolled.data, 'base64'));
    }

    // Scroll back up -> smooth expansion
    await cdp.evalExpr(`window.scrollTo(0, 0); window.dispatchEvent(new Event('scroll'));`);
    await new Promise((r) => setTimeout(r, 350));
    const navExpanded = await cdp.evalExpr(`document.querySelector('nav[aria-label="Primary student navigation"]')?.getAttribute('data-nav-hidden')`);
    if (navExpanded !== 'false') {
      throw new Error(`Expected floating nav to expand on scroll up (data-nav-hidden=false), got ${navExpanded}`);
    }

    // Verify Dark Mode persists across reload, then switch back to Light Mode via Settings for Desktop Showcase
    await cdp.evalExpr(`window.__preDarkReload = true`);
    await cdp.send('Page.reload');
    {
      let darkReloadOk = false;
      const t0 = Date.now();
      while (Date.now() - t0 < 12000) {
        try {
          const hit = await cdp.evalExpr(`window.__preDarkReload === undefined && Boolean(document.body?.innerText?.includes('Elena'))`);
          if (hit) {
            darkReloadOk = true;
            break;
          }
        } catch {
          // ignore transient context reset while browser reloads
        }
        await new Promise((r) => setTimeout(r, 100));
      }
      if (!darkReloadOk) throw new Error('Dark reload check timed out');
    }
    const persistedDark = await cdp.evalExpr(`document.documentElement.classList.contains('dark')`);
    if (!persistedDark) throw new Error('Dark Mode did not survive page reload');

    // Switch back to Light Mode via Settings & verify Desktop Showcase
    await setThemeViaSettings('Light Mode', null);
    await cdp.send('Page.navigate', { url: `${origin}/home` });
    {
      let homeMounted = false;
      const t0 = Date.now();
      while (Date.now() - t0 < 10000) {
        try {
          const hit = await cdp.evalExpr(`Boolean(document.getElementById('mobile-viewport-root') && document.body?.innerText?.includes('QC Tertiary Academic Scholarship'))`);
          if (hit) {
            homeMounted = true;
            break;
          }
        } catch {}
        await new Promise((r) => setTimeout(r, 100));
      }
      if (!homeMounted) throw new Error('Home did not mount before Desktop Showcase check');
    }
    if (screenshotDir) {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: 1440,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await new Promise((r) => setTimeout(r, 500));
      const phoneRectDesktop = await cdp.evalExpr(`(() => {
        const el = document.getElementById('mobile-viewport-root');
        const r = el ? el.getBoundingClientRect() : null;
        return r ? { w: Math.round(r.width), h: Math.round(r.height), ratio: Number((r.height / r.width).toFixed(2)) } : null;
      })()`);
      if (!phoneRectDesktop || phoneRectDesktop.ratio < 2.0) {
        throw new Error('Desktop phone mockup ratio is too chubby: ' + JSON.stringify(phoneRectDesktop));
      }
      const sDesk = await cdp.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(screenshotDir, 'home_light_desktop.png'), Buffer.from(sDesk.data, 'base64'));

      // Also verify standard Windows laptop viewport (1366x640) keeps true slim smartphone proportions
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: 1366,
        height: 640,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await new Promise((r) => setTimeout(r, 450));
      const phoneRectLaptop = await cdp.evalExpr(`(() => {
        const el = document.getElementById('mobile-viewport-root');
        const r = el ? el.getBoundingClientRect() : null;
        return r ? { w: Math.round(r.width), h: Math.round(r.height), ratio: Number((r.height / r.width).toFixed(2)) } : null;
      })()`);
      if (!phoneRectLaptop || phoneRectLaptop.ratio < 2.0) {
        throw new Error('Laptop 1366x640 phone mockup ratio is too chubby: ' + JSON.stringify(phoneRectLaptop));
      }
      const sLaptop = await cdp.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(screenshotDir, 'home_light_laptop_1366.png'), Buffer.from(sLaptop.data, 'base64'));

      // Restore mobile viewport
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: 390,
        height: 844,
        deviceScaleFactor: 2,
        mobile: true,
      });
      await new Promise((r) => setTimeout(r, 300));
    }

    // Session persistence across reload (ensure we wait for the NEW post-reload DOM, not pre-reload DOM)
    await cdp.evalExpr(`window.__preReloadMarker = true`);
    await cdp.send('Page.reload');
    {
      let persistReloadOk = false;
      const t0 = Date.now();
      while (Date.now() - t0 < 12000) {
        try {
          const hit = await cdp.evalExpr(`window.__preReloadMarker === undefined && window.location.pathname === '/home' && Boolean(document.querySelector('nav[aria-label="Primary student navigation"]'))`);
          if (hit) {
            persistReloadOk = true;
            break;
          }
        } catch {
          // ignore transient context reset while browser reloads
        }
        await new Promise((r) => setTimeout(r, 100));
      }
      if (!persistReloadOk) throw new Error('Reload did not settle on /home');
    }
    await new Promise((r) => setTimeout(r, 250));

    // Offline banner verification
    await cdp.evalExpr(`window.dispatchEvent(new Event('offline'))`);
    await cdp.evalExpr(`
      new Promise((resolve, reject) => {
        const t0 = Date.now();
        const check = () => {
          if (document.body.innerText.includes('Offline mode')) return resolve(true);
          if (Date.now() - t0 > 4000) return reject(new Error('Expected OfflineBanner to appear on offline event'));
          setTimeout(check, 80);
        };
        check();
      })
    `);
    await cdp.evalExpr(`window.dispatchEvent(new Event('online'))`);
    await new Promise((r) => setTimeout(r, 250));

    // Verify secondary Liquid Glass screens (applications, vault, tracker, scholar-id, more, opportunities) for zero horizontal overflow & visual captures
    const extraRoutes = [
      { route: '/applications', shot: 'screen_applications.png' },
      { route: '/vault', shot: 'screen_vault.png' },
      { route: '/tracker', shot: 'screen_tracker.png' },
      { route: '/scholar-id', shot: 'screen_scholar_id.png' },
      { route: '/opportunities', shot: 'screen_opportunities.png' },
      { route: '/more', shot: 'screen_more.png' },
    ];
    for (const item of extraRoutes) {
      await cdp.send('Page.navigate', { url: `${origin}${item.route}` });
      await cdp.evalExpr(`
        new Promise((resolve, reject) => {
          const t0 = Date.now();
          const check = () => {
            if (window.location.pathname === ${JSON.stringify(item.route)} && document.querySelector('[data-testid="ask-govserve-orb"]')) {
              return resolve(true);
            }
            if (Date.now() - t0 > 10000) return reject(new Error('Route shell + 3D Toga Orb did not hydrate on ' + ${JSON.stringify(item.route)}));
            setTimeout(check, 80);
          };
          check();
        })
      `);
      await new Promise((r) => setTimeout(r, 450));
      const ov = await cdp.evalExpr(`document.documentElement.scrollWidth - document.documentElement.clientWidth`);
      if (ov > 2) throw new Error(`Horizontal overflow on ${item.route}: ${ov}px`);
      if (item.route === '/opportunities') {
        // Wait for lazy route chunk + /scholarships API response before checking looping <video> cards
        let videoCheck = null;
        for (let w = 0; w < 24; w++) {
          videoCheck = await cdp.evalExpr(`(() => {
            const vids = Array.from(document.querySelectorAll('video[poster*="/media/videos/"]'));
            const visibleLoaded = vids.filter((v) => v.getAttribute('src')?.endsWith('.mp4'));
            const first = visibleLoaded[0];
            return {
              count: vids.length,
              posters: vids.map((v) => v.getAttribute('poster')),
              loadedCount: visibleLoaded.length,
              firstState: first ? {
                src: first.getAttribute('src'),
                muted: first.muted,
                loop: first.loop,
                playsInline: first.playsInline,
                controls: first.hasAttribute('controls'),
                readyState: first.readyState,
                paused: first.paused,
                videoWidth: first.videoWidth,
                videoHeight: first.videoHeight,
              } : null,
            };
          })()`);
          if (videoCheck && videoCheck.count >= 10 && videoCheck.firstState?.readyState >= 2) break;
          await new Promise((r) => setTimeout(r, 250));
        }
        if (!videoCheck || videoCheck.count < 10) {
          const diag = await cdp.evalExpr(`document.body.innerText.slice(0, 400)`);
          throw new Error(`Expected >= 10 looping <video> banners on QCYDO tab, found ${JSON.stringify(videoCheck)} | body: ${diag}`);
        }
        if (new Set(videoCheck.posters).size !== videoCheck.posters.length) {
          throw new Error(`Expected unique video poster/clip per QCYDO card, duplicates found: ${JSON.stringify(videoCheck.posters)}`);
        }
        if (!videoCheck.firstState?.muted || !videoCheck.firstState?.loop || !videoCheck.firstState?.playsInline || videoCheck.firstState?.controls || (videoCheck.firstState?.videoWidth || 0) < 300) {
          throw new Error(`Top card <video> failed mobile autoplay/metadata checks: ${JSON.stringify(videoCheck.firstState)}`);
        }
      }
      if (item.route === '/tracker' || item.route === '/opportunities') {
        const hasBackBtn = await cdp.evalExpr(`Boolean(document.querySelector('header button[aria-label="Go back"]'))`);
        if (!hasBackBtn) {
          throw new Error(`Expected visible navy SubScreenHeader back button on ${item.route}`);
        }
      }
      // Verify 3D floating Toga Ask GovServe Orb floats across ALL authenticated routes
      const hasFloatingToga = await cdp.evalExpr(`Boolean(document.querySelector('[data-testid="ask-govserve-orb"]'))`);
      if (!hasFloatingToga) {
        throw new Error(`Expected floating 3D Toga Ask GovServe orb on ${item.route}`);
      }
      if (screenshotDir) {
        const snap = await cdp.send('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(path.join(screenshotDir, item.shot), Buffer.from(snap.data, 'base64'));

        // Verify Digital Scholar ID back-side "Click here" QR callout, Download QR button, & zero-scroll QR Pass BottomSheet
        if (item.route === '/scholar-id') {
          await cdp.evalExpr(`
            new Promise((resolve, reject) => {
              const t0 = Date.now();
              const check = () => {
                const btn = document.querySelector('button[aria-label="Flip to QR back"]');
                if (btn) { btn.click(); return resolve(true); }
                if (Date.now() - t0 > 8000) return reject(new Error('Flip to QR back button did not mount'));
                setTimeout(check, 80);
              };
              check();
            })
          `);
          await new Promise((r) => setTimeout(r, 700));
          const hasCallout = await cdp.evalExpr(`Boolean(document.querySelector('[data-testid="scholar-id-qr-callout"]'))`);
          if (!hasCallout) {
            throw new Error('Expected "Click here · Open & Download QR" callout on Scholar ID back');
          }
          const sIdBack = await cdp.send('Page.captureScreenshot', { format: 'png' });
          fs.writeFileSync(path.join(screenshotDir, 'scholar_id_back_callout.png'), Buffer.from(sIdBack.data, 'base64'));

          // Tap the callout badge to open the Official Verification QR Pass sheet
          await cdp.evalExpr(`document.querySelector('[data-testid="scholar-id-qr-callout"]')?.click()`);
          await new Promise((r) => setTimeout(r, 450));
          for (const vp of [
            { w: 390, h: 844, shot: 'qr_pass_sheet_fixed.png' },
            { w: 360, h: 640, shot: 'qr_pass_small_360x640.png' },
            { w: 320, h: 568, shot: null },
          ]) {
            await cdp.send('Emulation.setDeviceMetricsOverride', { width: vp.w, height: vp.h, deviceScaleFactor: 2, mobile: true });
            await new Promise((r) => setTimeout(r, 250));
            const qrSheetCheck = await cdp.evalExpr(`(() => {
              const dlg = document.querySelector('[data-bottom-sheet-open="true"]');
              const body = dlg?.querySelector('.overflow-y-auto');
              const hasDownloadBtn = Boolean(Array.from(dlg?.querySelectorAll('button') || []).find((b) => /Download QR/i.test(b.innerText)));
              return {
                portaledDirectChild: Boolean(dlg && dlg.parentElement && (dlg.parentElement.id === 'mobile-viewport-root' || dlg.parentElement === document.body)),
                needsScroll: body ? body.scrollHeight - body.clientHeight > 4 : true,
                scrollDiff: body ? body.scrollHeight - body.clientHeight : -1,
                hasDownloadBtn,
              };
            })()`);
            if (!qrSheetCheck.portaledDirectChild || qrSheetCheck.needsScroll || !qrSheetCheck.hasDownloadBtn) {
              throw new Error(`QR Pass BottomSheet failed no-scroll/portal/download check at ${vp.w}x${vp.h}: ` + JSON.stringify(qrSheetCheck));
            }
            if (vp.shot) {
              const sQr = await cdp.send('Page.captureScreenshot', { format: 'png' });
              fs.writeFileSync(path.join(screenshotDir, vp.shot), Buffer.from(sQr.data, 'base64'));
            }
          }
          await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
          await cdp.evalExpr(`document.querySelector('[data-bottom-sheet-open="true"] button[aria-label="Close"]')?.click()`);
          await new Promise((r) => setTimeout(r, 300));
        }

        if (item.route === '/vault') {
          await cdp.evalExpr(`
            new Promise((resolve, reject) => {
              const t0 = Date.now();
              const check = () => {
                const btn = Array.from(document.querySelectorAll('button')).find((b) => /^\\s*Upload\\s*$/i.test(b.innerText));
                if (btn) { btn.click(); return resolve(true); }
                if (Date.now() - t0 > 8000) return reject(new Error('Vault Upload button did not mount'));
                setTimeout(check, 80);
              };
              check();
            })
          `);
          await new Promise((r) => setTimeout(r, 450));
          for (const vp of [
            { w: 390, h: 844, shot: 'vault_upload_sheet_fixed.png' },
            { w: 360, h: 640, shot: 'vault_upload_small_360x640.png' },
            { w: 320, h: 568, shot: null },
          ]) {
            await cdp.send('Emulation.setDeviceMetricsOverride', { width: vp.w, height: vp.h, deviceScaleFactor: 2, mobile: true });
            await new Promise((r) => setTimeout(r, 250));
            const vaultSheetCheck = await cdp.evalExpr(`(() => {
              const dlg = document.querySelector('[data-bottom-sheet-open="true"]');
              const body = dlg?.querySelector('.overflow-y-auto');
              return {
                portaledDirectChild: Boolean(dlg && dlg.parentElement && (dlg.parentElement.id === 'mobile-viewport-root' || dlg.parentElement === document.body)),
                needsScroll: body ? body.scrollHeight - body.clientHeight > 4 : true,
                scrollDiff: body ? body.scrollHeight - body.clientHeight : -1,
              };
            })()`);
            if (!vaultSheetCheck.portaledDirectChild || vaultSheetCheck.needsScroll) {
              throw new Error(`Vault Upload BottomSheet failed no-scroll/portal check at ${vp.w}x${vp.h}: ` + JSON.stringify(vaultSheetCheck));
            }
            if (vp.shot) {
              const sUpload = await cdp.send('Page.captureScreenshot', { format: 'png' });
              fs.writeFileSync(path.join(screenshotDir, vp.shot), Buffer.from(sUpload.data, 'base64'));
            }
          }
          await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
          await cdp.evalExpr(`document.querySelector('[data-bottom-sheet-open="true"] button[aria-label="Close"]')?.click()`);
          await new Promise((r) => setTimeout(r, 350));

          // Verify Vault Prestige Aurora Header matches Home GPU-composited orb motion
          const vaultHdrAnim = await cdp.evalExpr(`(() => {
            const orb = document.querySelector('[data-testid="vault-aurora-header"] .hero-orb-sky');
            return orb ? getComputedStyle(orb).animationName : 'missing';
          })()`);
          if (!String(vaultHdrAnim).includes('heroOrbDriftA')) {
            throw new Error(`Expected Vault Prestige Aurora orb animation, got ${vaultHdrAnim}`);
          }

          // Scroll to Uploaded Files list & capture screenshot
          await cdp.evalExpr(`Array.from(document.querySelectorAll('h2')).find((el) => /Your Vault Files/i.test(el.textContent || ''))?.scrollIntoView({ behavior: 'instant', block: 'start' })`);
          await new Promise((r) => setTimeout(r, 400));
          const sVaultFiles = await cdp.send('Page.captureScreenshot', { format: 'png' });
          fs.writeFileSync(path.join(screenshotDir, 'vault_files_list.png'), Buffer.from(sVaultFiles.data, 'base64'));

          // 1) Open Uploaded PNG Image & verify real Image Viewer renders
          await cdp.evalExpr(`Array.from(document.querySelectorAll('[role="button"].glass-surface')).find((el) => el.textContent && el.textContent.includes('QCitizen_School_ID.png'))?.click()`);
          await new Promise((r) => setTimeout(r, 450));
          const imgViewerOk = await cdp.evalExpr(`(() => {
            const img = document.querySelector('[data-testid="vault-preview-image"]');
            return Boolean(img && img.complete && img.naturalWidth > 0);
          })()`);
          if (!imgViewerOk) {
            throw new Error('Expected uploaded image to render live inside Vault Document Viewer');
          }
          const sImgViewer = await cdp.send('Page.captureScreenshot', { format: 'png' });
          fs.writeFileSync(path.join(screenshotDir, 'vault_viewer_image.png'), Buffer.from(sImgViewer.data, 'base64'));
          await cdp.evalExpr(`document.querySelector('button[aria-label="Close document viewer"]')?.click()`);
          await new Promise((r) => setTimeout(r, 350));

          // 2) Open Uploaded PDF & verify real PDF.js canvas renders crisp PDF page
          await cdp.evalExpr(`Array.from(document.querySelectorAll('[role="button"].glass-surface')).find((el) => el.textContent && el.textContent.includes('COR_AY2026_1stSem.pdf'))?.click()`);
          const pdfCanvasOk = await cdp.evalExpr(`
            new Promise((resolve) => {
              const t0 = Date.now();
              const check = () => {
                const c = document.querySelector('[data-testid="vault-preview-pdf-canvas"]');
                if (c && c.width > 120 && c.height > 80 && getComputedStyle(c).opacity !== '0') return resolve(true);
                if (Date.now() - t0 > 9000) return resolve(false);
                setTimeout(check, 100);
              };
              check();
            })
          `);
          if (!pdfCanvasOk) {
            throw new Error('Expected real PDF.js canvas to render uploaded PDF page live');
          }
          await new Promise((r) => setTimeout(r, 200));
          const sPdfViewer = await cdp.send('Page.captureScreenshot', { format: 'png' });
          fs.writeFileSync(path.join(screenshotDir, 'vault_viewer_pdf.png'), Buffer.from(sPdfViewer.data, 'base64'));
          await cdp.evalExpr(`document.querySelector('button[aria-label="Close document viewer"]')?.click()`);
          await new Promise((r) => setTimeout(r, 350));

          // 3) Open Official Scholar Award Certificate & verify live Certificate renders
          await cdp.evalExpr(`Array.from(document.querySelectorAll('[role="button"].glass-surface')).find((el) => el.textContent && el.textContent.includes('Official_Scholar_Award_Certificate'))?.click()`);
          await new Promise((r) => setTimeout(r, 450));
          const certViewerOk = await cdp.evalExpr(`Boolean(document.querySelector('[data-testid="vault-preview-certificate"]') && document.body.innerText.includes('Elena Reyes'))`);
          if (!certViewerOk) {
            throw new Error('Expected Official Scholar Award Certificate preview to render for Elena Reyes');
          }
          const sCertViewer = await cdp.send('Page.captureScreenshot', { format: 'png' });
          fs.writeFileSync(path.join(screenshotDir, 'vault_viewer_certificate.png'), Buffer.from(sCertViewer.data, 'base64'));
          await cdp.evalExpr(`document.querySelector('button[aria-label="Close document viewer"]')?.click()`);
          await new Promise((r) => setTimeout(r, 300));
        }

        if (item.route === '/opportunities') {
          // Scroll to trigger lazy-load playback on lower cards & pause offscreen upper cards
          await cdp.evalExpr(`window.scrollTo({ top: 420, behavior: 'instant' })`);
          await new Promise((r) => setTimeout(r, 700));
          const midCheck = await cdp.evalExpr(`(() => {
            const vids = Array.from(document.querySelectorAll('video[poster*="/media/videos/"]'));
            return vids.map((v) => ({
              poster: v.getAttribute('poster'),
              src: v.getAttribute('src'),
              dataPlaying: v.getAttribute('data-playing'),
            }));
          })()`);
          const activeMid = midCheck.filter((v) => v.dataPlaying === 'true');
          if (activeMid.length < 1 || activeMid.length >= midCheck.length) {
            throw new Error(`Expected viewport-scoped video playback (subset playing), got ${JSON.stringify(midCheck)}`);
          }
          const sOppMid = await cdp.send('Page.captureScreenshot', { format: 'png' });
          fs.writeFileSync(path.join(screenshotDir, 'opportunities_scrolled.png'), Buffer.from(sOppMid.data, 'base64'));

          // Switch to External, Bursaries, Work-Study tabs & capture screenshots + verify unique MP4 videos
          for (const [tabText, shotName] of [
            ['External', 'opportunities_external.png'],
            ['Bursaries', 'opportunities_bursaries.png'],
            ['Work-Study', 'opportunities_workstudy.png'],
          ]) {
            await cdp.evalExpr(`window.scrollTo({ top: 0, behavior: 'instant' })`);
            await cdp.evalExpr(`Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').includes('${tabText}'))?.click()`);
            await new Promise((r) => setTimeout(r, 700));
            const tabVids = await cdp.evalExpr(`Array.from(document.querySelectorAll('video[poster*="/media/videos/"]')).map((v) => ({ poster: v.getAttribute('poster'), src: v.getAttribute('src'), readyState: v.readyState }))`);
            if (!Array.isArray(tabVids) || tabVids.length < 3 || new Set(tabVids.map((x) => x.poster)).size !== tabVids.length) {
              throw new Error(`Expected >= 3 unique video banners in ${tabText} tab, found ${JSON.stringify(tabVids)}`);
            }
            const tabSnap = await cdp.send('Page.captureScreenshot', { format: 'png' });
            fs.writeFileSync(path.join(screenshotDir, shotName), Buffer.from(tabSnap.data, 'base64'));
          }
          await cdp.evalExpr(`window.scrollTo({ top: 0, behavior: 'instant' })`);
          await new Promise((r) => setTimeout(r, 200));
        }

        if (item.route === '/applications') {
          // Verify animated wave tracks exist and capture Dark Mode + 360px views via Settings theme
          const waveCount = await cdp.evalExpr(`document.querySelectorAll('.govserve-wave-track').length`);
          if (waveCount < 2) throw new Error(`Expected animated GovServeLiquidWave tracks on /applications, found ${waveCount}`);
          await setThemeViaSettings('Dark Mode', null);
          await cdp.send('Page.navigate', { url: `${origin}/applications` });
          await new Promise((r) => setTimeout(r, 450));
          const sAppDark = await cdp.send('Page.captureScreenshot', { format: 'png' });
          fs.writeFileSync(path.join(screenshotDir, 'applications_390_dark.png'), Buffer.from(sAppDark.data, 'base64'));

          await cdp.send('Emulation.setDeviceMetricsOverride', { width: 360, height: 800, deviceScaleFactor: 2, mobile: true });
          await new Promise((r) => setTimeout(r, 300));
          const ovApp360 = await cdp.evalExpr(`document.documentElement.scrollWidth - document.documentElement.clientWidth`);
          if (ovApp360 > 2) throw new Error(`Horizontal overflow on /applications at 360px: ${ovApp360}px`);
          const sApp360Dark = await cdp.send('Page.captureScreenshot', { format: 'png' });
          fs.writeFileSync(path.join(screenshotDir, 'applications_360_dark.png'), Buffer.from(sApp360Dark.data, 'base64'));

          await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
          await setThemeViaSettings('Light Mode', null);
          await new Promise((r) => setTimeout(r, 350));
        }
      }
    }

    // Verify Student Profile Quezon City School Picker & Strict QC Residency Restrictions
    await cdp.send('Page.navigate', { url: `${origin}/profile` });
    await cdp.evalExpr(`
      new Promise((resolve, reject) => {
        const t0 = Date.now();
        const check = () => {
          if (document.querySelector('[data-testid="profile-qc-school-picker"]') && document.querySelector('[data-testid="profile-qc-barangay-picker"]')) {
            return resolve(true);
          }
          if (Date.now() - t0 > 9000) return reject(new Error('Profile QC pickers did not mount'));
          setTimeout(check, 80);
        };
        check();
      })
    `);
    await new Promise((r) => setTimeout(r, 350));

    // Open QC School Picker, search "UP Diliman", capture screenshot, select it
    await cdp.evalExpr(`document.querySelector('[data-testid="profile-qc-school-picker"]')?.click()`);
    await new Promise((r) => setTimeout(r, 380));
    await cdp.evalExpr(`(() => {
      const inp = document.querySelector('input[aria-label="Search Quezon City schools"]');
      if (!inp) return;
      const d = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
      d.set.call(inp, 'UP Diliman');
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await new Promise((r) => setTimeout(r, 250));
    if (screenshotDir) {
      const sSchoolPicker = await cdp.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(screenshotDir, 'profile_qc_school_picker.png'), Buffer.from(sSchoolPicker.data, 'base64'));
    }
    await cdp.evalExpr(`Array.from(document.querySelectorAll('[data-qc-picker-open="true"] button')).find((b) => /University of the Philippines Diliman/i.test(b.innerText))?.click()`);
    await new Promise((r) => setTimeout(r, 350));

    // Open QC Barangay Picker, search "Commonwealth", capture screenshot, select it -> verifies District auto-updates to District 2
    await cdp.evalExpr(`document.querySelector('[data-testid="profile-qc-barangay-picker"]')?.click()`);
    await new Promise((r) => setTimeout(r, 380));
    await cdp.evalExpr(`(() => {
      const inp = document.querySelector('input[aria-label="Search Quezon City barangays"]');
      if (!inp) return;
      const d = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
      d.set.call(inp, 'Commonwealth');
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await new Promise((r) => setTimeout(r, 250));
    if (screenshotDir) {
      const sBgyPicker = await cdp.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(screenshotDir, 'profile_qc_barangay_picker.png'), Buffer.from(sBgyPicker.data, 'base64'));
    }
    await cdp.evalExpr(`Array.from(document.querySelectorAll('[data-qc-picker-open="true"] button')).find((b) => /Brgy\\. Commonwealth/i.test(b.innerText))?.click()`);
    await new Promise((r) => setTimeout(r, 350));

    const autoDist = await cdp.evalExpr(`document.querySelector('[data-testid="profile-qc-district-select"]')?.value`);
    if (autoDist !== 'District 2') {
      throw new Error(`Expected District to auto-update to District 2 after picking Commonwealth, got ${autoDist}`);
    }

    // Verify non-QC city is flagged, then enter a valid QC street address & save
    await cdp.evalExpr(`(() => {
      const inp = document.querySelector('[data-testid="profile-qc-street-input"]');
      const d = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
      d.set.call(inp, '123 Ayala Ave., Makati');
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await new Promise((r) => setTimeout(r, 200));
    const nonQcWarn = await cdp.evalExpr(`document.body.innerText.includes('outside Quezon City')`);
    if (!nonQcWarn) {
      throw new Error('Expected non-QC street address warning when entering Makati');
    }

    await cdp.evalExpr(`(() => {
      const inp = document.querySelector('[data-testid="profile-qc-street-input"]');
      const d = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
      d.set.call(inp, 'Blk 4 Lot 12, Commonwealth Ave.');
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await new Promise((r) => setTimeout(r, 250));
    await cdp.evalExpr(`document.querySelector('[data-testid="profile-qc-school-picker"]')?.scrollIntoView({ behavior: 'instant', block: 'center' })`);
    await new Promise((r) => setTimeout(r, 250));
    const hasVerifiedPreview = await cdp.evalExpr(`/Verified Quezon City Address/i.test(document.body.innerText) && document.body.innerText.includes('Quezon City 1121')`);
    if (!hasVerifiedPreview) {
      throw new Error('Expected Verified Quezon City Address preview with ZIP 1121');
    }
    if (screenshotDir) {
      const sProfileQc = await cdp.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(screenshotDir, 'profile_qc_residency.png'), Buffer.from(sProfileQc.data, 'base64'));
    }
    await cdp.evalExpr(`document.querySelector('form button[type="submit"]')?.click()`);
    await new Promise((r) => setTimeout(r, 700));

    // WebAuthn Passkey enrollment in Settings + Passwordless 1-Tap Sign In
    await cdp.send('Page.navigate', { url: `${origin}/settings` });
    await cdp.evalExpr(
      `new Promise((resolve, reject) => {
        const t0 = Date.now();
        const check = () => {
          const btn = Array.from(document.querySelectorAll('button')).find((b) => /Enable .*Passkey|Enable Biometrics|Enable Touch ID|Enable Face ID|Enable Fingerprint/i.test(b.innerText));
          if (btn) {
            btn.click();
            return resolve(true);
          }
          if (Date.now() - t0 > 8000) return reject(new Error('Passkey enroll button not found on Settings screen'));
          setTimeout(check, 100);
        };
        check();
      })`,
      { userGesture: true }
    );
    await cdp.evalExpr(`
      new Promise((resolve, reject) => {
        const t0 = Date.now();
        const check = () => {
          if (/Passkey|Trusted|Remove/i.test(document.body.innerText) && document.body.innerText.includes('Remove')) return resolve(true);
          if (Date.now() - t0 > 8000) return reject(new Error('Passkey enrollment did not complete'));
          setTimeout(check, 100);
        };
        check();
      })
    `);

    // Set up 4-Digit Quick Unlock MPIN in Settings
    await cdp.evalExpr(`
      Array.from(document.querySelectorAll('button')).find((b) => /Set Up 4-Digit MPIN/i.test(b.innerText))?.click()
    `);
    await cdp.evalExpr(`
      new Promise((resolve, reject) => {
        const t0 = Date.now();
        const check = () => {
          if (document.body.innerText.includes('Set Your 4-Digit MPIN')) return resolve(true);
          if (Date.now() - t0 > 5000) return reject(new Error('MPIN setup sheet did not open'));
          setTimeout(check, 80);
        };
        check();
      })
    `);
    for (const d of ['4', '8', '2', '9']) {
      await cdp.evalExpr(`Array.from(document.querySelectorAll('[data-bottom-sheet-open="true"] button')).find((b) => b.innerText.trim() === ${JSON.stringify(d)})?.click()`);
      await new Promise((r) => setTimeout(r, 80));
    }
    await cdp.evalExpr(`
      new Promise((resolve, reject) => {
        const t0 = Date.now();
        const check = () => {
          if (document.body.innerText.includes('Confirm Your 4-Digit MPIN')) return resolve(true);
          if (Date.now() - t0 > 4000) return reject(new Error('Did not advance to Confirm Your 4-Digit MPIN'));
          setTimeout(check, 60);
        };
        check();
      })
    `);
    for (const d of ['4', '8', '2', '9']) {
      await cdp.evalExpr(`Array.from(document.querySelectorAll('[data-bottom-sheet-open="true"] button')).find((b) => b.innerText.trim() === ${JSON.stringify(d)})?.click()`);
      await new Promise((r) => setTimeout(r, 80));
    }
    await cdp.evalExpr(`
      new Promise((resolve, reject) => {
        const t0 = Date.now();
        const check = () => {
          if (document.body.innerText.includes('Change MPIN')) return resolve(true);
          if (Date.now() - t0 > 6000) return reject(new Error('MPIN setup did not persist Change MPIN state'));
          setTimeout(check, 80);
        };
        check();
      })
    `);

    // Verify Sound, Haptics & Motion settings controls + persistence + 360px/390px/430px widths
    const motionSoundState = await cdp.evalExpr(`(() => {
      const soundSw = document.querySelector('button[role="switch"][aria-label="Sound Effects"]');
      const hapticSw = document.querySelector('button[role="switch"][aria-label="Haptic Feedback"]');
      const motionSw = document.querySelector('button[role="switch"][aria-label="Reduce Motion"]');
      const vol = document.querySelector('input[type="range"][aria-label="Sound Volume"]');
      if (!soundSw || !hapticSw || !motionSw || !vol) {
        return { ok: false, reason: 'Missing sound/haptics/motion control on Settings' };
      }
      soundSw.click();
      motionSw.click();
      return {
        ok: true,
        soundSaved: localStorage.getItem('eduscholar_mobile_sound_enabled'),
        motionSaved: localStorage.getItem('eduscholar_mobile_reduced_motion'),
        dataMotion: document.documentElement.getAttribute('data-motion'),
      };
    })()`);
    await new Promise((r) => setTimeout(r, 150));
    const persisted = await cdp.evalExpr(`({
      soundSaved: localStorage.getItem('eduscholar_mobile_sound_enabled'),
      motionSaved: localStorage.getItem('eduscholar_mobile_reduced_motion'),
      dataMotion: document.documentElement.getAttribute('data-motion'),
    })`);
    if (!motionSoundState?.ok || persisted.soundSaved !== '0' || persisted.motionSaved !== '1' || persisted.dataMotion !== 'reduced') {
      throw new Error('Sound/Motion preference persistence failed: ' + JSON.stringify({ motionSoundState, persisted }));
    }
    // Restore standard defaults after checking reduced-motion toggle
    await cdp.evalExpr(`(() => {
      document.querySelector('button[role="switch"][aria-label="Sound Effects"]')?.click();
      document.querySelector('button[role="switch"][aria-label="Reduce Motion"]')?.click();
    })()`);

    // Verify 360px, 390px, and 430px viewports have zero horizontal overflow across key routes (including /opportunities videos)
    for (const width of [360, 390, 430]) {
      await cdp.send('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 2, mobile: true });
      for (const r of ['/home', '/opportunities', '/tracker', '/vault', '/notifications', '/messages', '/settings']) {
        await cdp.send('Page.navigate', { url: `${origin}${r}` });
        await new Promise((res) => setTimeout(res, 450));
        const ov = await cdp.evalExpr(`document.documentElement.scrollWidth - document.documentElement.clientWidth`);
        if (ov > 2) throw new Error(`Horizontal overflow at ${width}px on ${r}: ${ov}px`);
      }
    }
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });

    // Sign out via Log Out + confirmation sheet & verify Quick Unlock Split Card + MPIN Login + Biometrics Login
    await cdp.send('Page.navigate', { url: `${origin}/more` });
    await cdp.evalExpr(`
      new Promise((resolve, reject) => {
        const t0 = Date.now();
        const check = () => {
          const btn = Array.from(document.querySelectorAll('button')).find((b) => /^\\s*Log Out\\s*$/i.test(b.innerText));
          if (btn) {
            btn.click();
            return resolve(true);
          }
          if (Date.now() - t0 > 8000) return reject(new Error('Log Out button not found on /more'));
          setTimeout(check, 100);
        };
        check();
      })
    `);
    await cdp.evalExpr(`
      new Promise((resolve, reject) => {
        const t0 = Date.now();
        const check = () => {
          const btns = Array.from(document.querySelectorAll('button')).filter((b) => /^\\s*Log Out\\s*$/i.test(b.innerText));
          if (btns.length >= 2 || document.querySelector('[role="dialog"], [data-bottom-sheet-open="true"]')) {
            const confirmBtn = btns[btns.length - 1];
            if (confirmBtn) {
              confirmBtn.click();
              return resolve(true);
            }
          }
          if (Date.now() - t0 > 5000) return reject(new Error('Confirm Log Out button not found in sheet'));
          setTimeout(check, 80);
        };
        check();
      })
    `);
    await new Promise((r) => setTimeout(r, 700));
    if (screenshotDir) {
      const sQuick = await cdp.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(screenshotDir, 'login_quick_unlock.png'), Buffer.from(sQuick.data, 'base64'));
    }

    // Unlock cleanly via MPIN Login split tile (first test wrong MPIN validation, then correct MPIN)
    await cdp.evalExpr(`document.querySelector('button[aria-label="MPIN Login"]')?.click()`);
    await new Promise((r) => setTimeout(r, 350));
    if (screenshotDir) {
      const sPad = await cdp.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(screenshotDir, 'login_mpin_pad.png'), Buffer.from(sPad.data, 'base64'));
    }
    // Wrong MPIN -> clear server validation message & stay on /login
    for (const d of ['9', '1', '7', '3']) {
      await cdp.evalExpr(`Array.from(document.querySelectorAll('button')).find((b) => b.innerText.trim() === ${JSON.stringify(d)})?.click()`);
      await new Promise((r) => setTimeout(r, 60));
    }
    await cdp.evalExpr(`
      new Promise((resolve, reject) => {
        const t0 = Date.now();
        const check = () => {
          const alertText = document.querySelector('[role="alert"]')?.textContent || '';
          if (/incorrect|invalid|attempt/i.test(alertText)) return resolve(true);
          if (Date.now() - t0 > 6000) return reject(new Error('Expected wrong MPIN validation alert, got: ' + alertText));
          setTimeout(check, 80);
        };
        check();
      })
    `);
    // Correct MPIN -> verified server-side unlock to /home
    for (const d of ['4', '8', '2', '9']) {
      await cdp.evalExpr(`Array.from(document.querySelectorAll('button')).find((b) => b.innerText.trim() === ${JSON.stringify(d)})?.click()`);
      await new Promise((r) => setTimeout(r, 60));
    }
    await cdp.evalExpr(`
      new Promise((resolve, reject) => {
        const t0 = Date.now();
        const check = () => {
          if (window.location.pathname === '/home') return resolve(true);
          if (Date.now() - t0 > 8000) return reject(new Error('MPIN unlock did not redirect to /home (path=' + window.location.pathname + ') | ' + document.body.innerText.replace(/\\s+/g, ' ').slice(0, 350)));
          setTimeout(check, 100);
        };
        check();
      })
    `);

    // Capture Dark Mode Login screen as well before Passkey 1-tap sign-in test
    await setThemeViaSettings('Dark Mode', null);

    // Also verify Biometrics Login (1-tap Passkey) on the Quick Unlock split card
    await cdp.send('Page.navigate', { url: `${origin}/more` });
    await cdp.evalExpr(`
      new Promise((resolve, reject) => {
        const t0 = Date.now();
        const check = () => {
          const btn = Array.from(document.querySelectorAll('button')).find((b) => /^\\s*Log Out\\s*$/i.test(b.innerText));
          if (btn) {
            btn.click();
            return resolve(true);
          }
          if (Date.now() - t0 > 8000) return reject(new Error('Log Out button not found on /more (2nd pass)'));
          setTimeout(check, 100);
        };
        check();
      })
    `);
    await cdp.evalExpr(`
      new Promise((resolve, reject) => {
        const t0 = Date.now();
        const check = () => {
          const btns = Array.from(document.querySelectorAll('button')).filter((b) => /^\\s*Log Out\\s*$/i.test(b.innerText));
          if (btns.length >= 2 || document.querySelector('[role="dialog"], [data-bottom-sheet-open="true"]')) {
            btns[btns.length - 1]?.click();
            return resolve(true);
          }
          if (Date.now() - t0 > 5000) return reject(new Error('Confirm Log Out button not found (2nd pass)'));
          setTimeout(check, 80);
        };
        check();
      })
    `);
    await new Promise((r) => setTimeout(r, 700));
    if (screenshotDir) {
      const sDarkQuick = await cdp.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(screenshotDir, 'login_dark_quick_unlock.png'), Buffer.from(sDarkQuick.data, 'base64'));
      // Switch briefly to email/password view in Dark Mode to capture full Dark Login form
      await cdp.evalExpr(`Array.from(document.querySelectorAll('button')).find((b) => /Password & OTP/i.test(b.innerText))?.click()`);
      await new Promise((r) => setTimeout(r, 350));
      const sDarkLogin = await cdp.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(screenshotDir, 'login_dark_mobile.png'), Buffer.from(sDarkLogin.data, 'base64'));
    }
    await cdp.evalExpr(
      `Array.from(document.querySelectorAll('button')).find((b) => /Biometrics Login|Sign in with/i.test((b.innerText || '') + ' ' + (b.getAttribute('aria-label') || ''))).click()`,
      { userGesture: true }
    );
    await cdp.evalExpr(`
      new Promise((resolve, reject) => {
        const t0 = Date.now();
        const check = () => {
          if (window.location.pathname === '/home') return resolve(true);
          if (Date.now() - t0 > 8000) return reject(new Error('Passkey login did not redirect to /home'));
          setTimeout(check, 100);
        };
        check();
      })
    `);

    // Verify Account Switching clears all local quick-unlock credentials & hides Biometrics/MPIN cleanly
    await cdp.send('Page.navigate', { url: `${origin}/more` });
    await cdp.evalExpr(`
      new Promise((resolve, reject) => {
        const t0 = Date.now();
        const check = () => {
          const btn = Array.from(document.querySelectorAll('button')).find((b) => /^\\s*Log Out\\s*$/i.test(b.innerText));
          if (btn) { btn.click(); return resolve(true); }
          if (Date.now() - t0 > 8000) return reject(new Error('Log Out button not found on /more (3rd pass)'));
          setTimeout(check, 100);
        };
        check();
      })
    `);
    await cdp.evalExpr(`
      new Promise((resolve, reject) => {
        const t0 = Date.now();
        const check = () => {
          const btns = Array.from(document.querySelectorAll('button')).filter((b) => /^\\s*Log Out\\s*$/i.test(b.innerText));
          if (btns.length >= 2 || document.querySelector('[role="dialog"], [data-bottom-sheet-open="true"]')) {
            btns[btns.length - 1]?.click();
            return resolve(true);
          }
          if (Date.now() - t0 > 5000) return reject(new Error('Confirm Log Out button not found (3rd pass)'));
          setTimeout(check, 80);
        };
        check();
      })
    `);
    await new Promise((r) => setTimeout(r, 600));
    await cdp.evalExpr(`Array.from(document.querySelectorAll('button')).find((b) => /Switch or forget account/i.test(b.innerText))?.click()`);
    await new Promise((r) => setTimeout(r, 400));
    const afterSwitchAudit = await cdp.evalExpr(`({
      hasQuickLogin: /Quick Login/i.test(document.body.innerText),
      hasBiometrics: Boolean(Array.from(document.querySelectorAll('button')).find((b) => /Biometrics Login|Sign in with (Fingerprint|Face ID|Touch ID|Passkey)/i.test((b.innerText || '') + ' ' + (b.getAttribute('aria-label') || '')))),
      hasMpin: Boolean(document.querySelector('button[aria-label="MPIN Login"]')),
    })`);
    if (afterSwitchAudit.hasQuickLogin || afterSwitchAudit.hasBiometrics || afterSwitchAudit.hasMpin) {
      throw new Error('Account switch did not clear Biometrics/MPIN quick-login methods: ' + JSON.stringify(afterSwitchAudit));
    }
    if (screenshotDir) {
      const sDarkFresh = await cdp.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(screenshotDir, 'login_dark_fresh.png'), Buffer.from(sDarkFresh.data, 'base64'));

      // Capture Dark Mode cold-launch splash (and verify it dismisses cleanly without blocking UI)
      await cdp.evalExpr(`sessionStorage.removeItem('eduscholar_launch_splash_v1'); window.__preSplashDarkReload = true;`);
      await cdp.send('Page.reload', { ignoreCache: false });
      let splashAppearedDark = false;
      const tDark = Date.now();
      while (Date.now() - tDark < 7000) {
        try {
          const hit = await cdp.evalExpr(`window.__preSplashDarkReload === undefined && Boolean(document.querySelector('[data-testid="app-launch-splash"]'))`);
          if (hit) {
            splashAppearedDark = true;
            break;
          }
        } catch {
          // ignore transient navigation context errors during reload
        }
        await new Promise((r) => setTimeout(r, 60));
      }
      if (!splashAppearedDark) {
        throw new Error('Dark Mode cold-launch splash screen did not render on reload');
      }
      await new Promise((r) => setTimeout(r, 420));
      const sSplashDark = await cdp.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(screenshotDir, 'launch_splash_dark.png'), Buffer.from(sSplashDark.data, 'base64'));

      await cdp.evalExpr(`
        new Promise((resolve, reject) => {
          const t0 = Date.now();
          const check = () => {
            if (!document.querySelector('[data-testid="app-launch-splash"]')) return resolve(true);
            if (Date.now() - t0 > 6000) return reject(new Error('Dark Mode cold-launch splash did not dismiss'));
            setTimeout(check, 80);
          };
          check();
        })
      `);

      // Real E2E Screenshot-QR Decode Verification: upload actual full-screen Scholar ID back screenshot into /qr-login!
      const idBackShotPath = path.join(screenshotDir, 'scholar_id_back_callout.png');
      if (fs.existsSync(idBackShotPath)) {
        await cdp.send('Page.navigate', { url: `${origin}/qr-login` });
        await cdp.evalExpr(`
          new Promise((resolve, reject) => {
            const t0 = Date.now();
            const check = () => {
              if (document.querySelector('input[type="file"][accept="image/*"]')) return resolve(true);
              if (Date.now() - t0 > 8000) return reject(new Error('QR file upload input did not mount on /qr-login'));
              setTimeout(check, 80);
            };
            check();
          })
        `);
        await cdp.send('DOM.enable');
        const { root } = await cdp.send('DOM.getDocument');
        const { nodeId } = await cdp.send('DOM.querySelector', {
          nodeId: root.nodeId,
          selector: 'input[type="file"][accept="image/*"]',
        });
        await cdp.send('DOM.setFileInputFiles', {
          nodeId,
          files: [idBackShotPath],
        });
        const qrDecodeResult = await cdp.evalExpr(`
          new Promise((resolve, reject) => {
            const t0 = Date.now();
            const check = () => {
              const txt = document.body?.innerText || '';
              if (/Confirm|6-digit|Elena|QCU-2026-8841|Verification Code/i.test(txt)) {
                return resolve({ ok: true, snippet: txt.slice(0, 220) });
              }
              if (/No readable QR code/i.test(txt)) {
                return reject(new Error('Screenshot QR decode failed: ' + txt.slice(0, 260)));
              }
              if (Date.now() - t0 > 12000) {
                return reject(new Error('Timed out waiting for uploaded Scholar ID screenshot QR decode: ' + txt.slice(0, 260)));
              }
              setTimeout(check, 120);
            };
            check();
          })
        `);
        if (!qrDecodeResult?.ok) {
          throw new Error('Expected uploaded Scholar ID screenshot to decode cleanly in /qr-login');
        }
      }
    }

    if (pageErrors.length > 0) {
      throw new Error(`Uncaught browser exceptions occurred: ${pageErrors.join(' | ')}`);
    }

    console.log('[E2E] PASS: All browser E2E checks & Liquid Glass Home assertions passed!');
  } finally {
    if (cdp) cdp.close();
    if (browserProc) {
      try {
        browserProc.kill();
      } catch {}
    }
    if (viteProc) {
      try {
        viteProc.kill();
      } catch {}
    }
    if (httpServer) {
      await new Promise((r) => httpServer.close(r));
    }
    await testDb.cleanupTestUsers(createdUserIds).catch(() => {});
    await testDb.pool.end().catch(() => {});
    await pgCluster.stop().catch(() => {});
    try {
      fs.rmSync(browserProfileDir, { recursive: true, force: true });
    } catch {}
  }
}

run().catch((err) => {
  console.error('[E2E] FAILED:', err);
  process.exit(1);
});
