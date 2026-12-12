import {
  createHash,
  randomBytes,
  randomUUID,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import {
  createReadStream,
  existsSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { dirname, extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import {
  CommerceStore,
  ShopError,
  emailOf,
  emailValid,
  publicAccount,
  publicOrder,
  requireThat,
  text,
} from "./commerce-store.mjs";
import { SupabaseBridge, SupabaseDatabase } from "./supabase-bridge.mjs";

const root = dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || process.env.VOXEN_PORT || 8713);
const hosted = process.env.NODE_ENV === "production";
const publicOrigin = hosted ? new URL(process.env.VOXEN_ADMIN_ORIGIN || "").origin : "";
const directory = resolve(root, process.env.VOXEN_DATA_DIR || "private");
const dist = resolve(root, "dist");
if (!existsSync(resolve(dist, "index.html")))
  throw new Error("Run npm run build before starting the commerce server.");
const shop = new CommerceStore(root, directory);
const databaseUrl = process.env.VOXEN_SUPABASE_DATABASE_URL;
const publicKey = process.env.VOXEN_SUPABASE_PUBLISHABLE_KEY;
const secretKey = process.env.VOXEN_SUPABASE_SECRET_KEY;
const supabase =
  databaseUrl && publicKey
    ? new SupabaseDatabase(
        process.env.VOXEN_SUPABASE_URL,
        publicKey,
        databaseUrl,
      )
    : secretKey
      ? new SupabaseBridge(process.env.VOXEN_SUPABASE_URL, secretKey)
      : null;
if (databaseUrl && !supabase)
  throw new Error(
    "The database link requires VOXEN_SUPABASE_PUBLISHABLE_KEY for customer authentication.",
  );
if (supabase) await shop.connect(supabase);
const signInProviders = {
  google: Boolean(supabase && process.env.VOXEN_GOOGLE_LOGIN === "true"),
  phone: Boolean(supabase && process.env.VOXEN_PHONE_LOGIN === "true"),
};
const oauth = new Map();
const passwordPath = resolve(directory, "admin-login.txt");
const adminOverride = process.env.VOXEN_ADMIN_PASSWORD;
if (hosted && (!adminOverride || !supabase))
  throw new Error("Production requires a configured admin password and Supabase connection.");
if (!adminOverride && !existsSync(passwordPath)) {
  try {
    writeFileSync(passwordPath, randomBytes(24).toString("base64url") + "\n", {
      flag: "wx",
      mode: 0o600,
    });
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
  }
}
const adminPassword =
  adminOverride || readFileSync(passwordPath, "utf8").trim();
if (adminPassword.length < 12)
  throw new Error("The admin password must be at least 12 characters.");
const digest = (value) => createHash("sha256").update(value).digest();
const adminHash = digest(adminPassword);

const sessions = new Map();
const attempts = new Map();
const lifetimes = { admin: 12 * 3600, customer: 7 * 86400 };
const sessionKey = (token) => digest(token).toString("hex");
const cookieName = (role) => "voxen_" + role;
const cookie = (req, role) =>
  req.headers.cookie
    ?.split(";")
    .map((value) => value.trim())
    .find((value) => value.startsWith(cookieName(role) + "="))
    ?.split("=")[1] || "";
function getSession(req, role) {
  const key = sessionKey(cookie(req, role));
  const session = sessions.get(key);
  if (session?.expires < Date.now()) sessions.delete(key);
  return session?.role === role && session.expires >= Date.now()
    ? session
    : null;
}
function signOut(req, res, role) {
  sessions.delete(sessionKey(cookie(req, role)));
  res.setHeader(
    "Set-Cookie",
    cookieName(role) + "=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0" + (hosted ? "; Secure" : ""),
  );
}
function startSession(req, res, role, accountId) {
  sessions.delete(sessionKey(cookie(req, role)));
  const now = Date.now();
  for (const [key, session] of sessions)
    if (session.expires < now) sessions.delete(key);
  const token = randomBytes(32).toString("base64url");
  sessions.set(sessionKey(token), {
    role,
    accountId,
    expires: now + lifetimes[role] * 1000,
  });
  res.setHeader(
    "Set-Cookie",
    cookieName(role) +
      "=" +
      token +
      "; HttpOnly; SameSite=Strict; Path=/; Max-Age=" +
      lifetimes[role] + (hosted ? "; Secure" : ""),
  );
}
function throttle(key, limit = 8, seconds = 600) {
  const now = Date.now();
  if (attempts.size > 256)
    for (const [id, entry] of attempts)
      if (entry.until <= now) attempts.delete(id);
  const last = attempts.get(key);
  const entry =
    last?.until > now ? last : { count: 0, until: now + seconds * 1000 };
  requireThat(
    entry.count < limit,
    "Too many attempts. Try again in a few minutes.",
    429,
  );
  entry.count++;
  attempts.set(key, entry);
}
function passwordDigest(password, salt) {
  return scryptSync(password, salt, 64, {
    N: 32768,
    r: 8,
    p: 3,
    maxmem: 70 * 1024 * 1024,
  });
}
function accountFor(req) {
  const session = getSession(req, "customer");
  return session
    ? shop.state.accounts.find((row) => row.id === session.accountId)
    : undefined;
}
function accountResponse(account) {
  return {
    account: account ? publicAccount(account) : null,
    orders: account
      ? shop.state.orders
          .filter((order) => order.accountId === account.id)
          .map(publicOrder)
      : [],
  };
}
async function authProfile(req, res, user) {
  requireThat(user?.id, "Supabase did not return a signed-in user.", 401);
  const metadata = user.user_metadata || {};
  const account = await shop.change((state) => {
    const existing = state.accounts.find((row) => row.id === user.id);
    const now = new Date().toISOString();
    const fields = {
      email: emailOf(user.email),
      phone: text(user.phone, 32),
      name: text(
        metadata.full_name ||
          metadata.name ||
          existing?.name ||
          user.email?.split("@")[0] ||
          "Customer",
        100,
      ),
      lastLoginAt: now,
    };
    if (existing) return Object.assign(existing, fields);
    const row = { id: user.id, createdAt: user.created_at || now, ...fields };
    state.accounts.push(row);
    return row;
  });
  startSession(req, res, "customer", account.id);
  return account;
}
async function body(req) {
  requireThat(
    req.headers["content-type"]?.split(";")[0] === "application/json",
    "A JSON request is required.",
    415,
  );
  const chunks = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    requireThat(length <= 64_000, "This request is too large.", 413);
    chunks.push(chunk);
  }
  let value;
  try {
    value = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new ShopError("This request contains invalid JSON.");
  }
  requireThat(
    value && typeof value === "object" && !Array.isArray(value),
    "Enter the required fields.",
  );
  return value;
}
function send(res, status, value) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(value));
}
function sourceOf(input) {
  const sources = {};
  for (const field of ["source", "medium", "campaign", "referrer"])
    sources[field] = text(input?.[field], 100);
  return {
    ...sources,
    source: sources.source || sources.referrer || "Direct",
    channel: input?.channel === "PC Builder" ? "PC Builder" : "Storefront",
  };
}

async function api(req, res, url) {
  const method = req.method;
  const path = url.pathname;
  if (path !== "/api/admin/login" && !path.startsWith("/api/auth/"))
    await shop.refresh();
  if (method === "GET" && path === "/api/catalog")
    return send(res, 200, shop.storefront());
  if (method === "GET" && path === "/api/components")
    return send(res, 200, shop.components());
  if (method === "GET" && path === "/api/account")
    return send(res, 200, {
      ...accountResponse(accountFor(req)),
      providers: signInProviders,
    });
  if (method === "GET" && path === "/api/admin/session")
    return send(res, 200, { authenticated: Boolean(getSession(req, "admin")) });

  if (path === "/api/admin/login" && method === "POST") {
    throttle("admin");
    const input = await body(req);
    requireThat(
      timingSafeEqual(digest(text(input.password, 200)), adminHash),
      "Incorrect admin password.",
      401,
    );
    attempts.delete("admin");
    startSession(req, res, "admin");
    return send(res, 200, { authenticated: true });
  }
  if (path.startsWith("/api/admin/")) {
    requireThat(getSession(req, "admin"), "Sign in to Voxen Admin.", 401);
    if (method === "GET" && path === "/api/admin/data")
      return send(res, 200, shop.adminData());
    if (method === "POST" && path === "/api/admin/logout") {
      signOut(req, res, "admin");
      return send(res, 200, { authenticated: false });
    }
    if (method === "POST" && path === "/api/admin/products") {
      await shop.saveProduct(await body(req));
      return send(res, 200, shop.adminData());
    }
    if (method === "POST" && path === "/api/admin/archive") {
      const input = await body(req);
      requireThat(
        typeof input.archived === "boolean",
        "Choose an archive state.",
      );
      await shop.setArchived(text(input.id, 120), input.archived);
      return send(res, 200, shop.adminData());
    }
    if (method === "POST" && path === "/api/admin/discounts") {
      await shop.saveCoupon(await body(req));
      return send(res, 200, shop.adminData());
    }
    if (method === "POST" && path === "/api/admin/order") {
      const input = await body(req);
      await shop.updateOrder(text(input.id, 36), input);
      return send(res, 200, shop.adminData());
    }
    if (method === "POST" && path === "/api/admin/customer") {
      const input = await body(req);
      const key = emailOf(input.email);
      requireThat(
        key &&
          (shop.state.accounts.some(
            (row) => row.id === key || row.email === key,
          ) ||
            shop.state.orders.some((row) => row.customer.email === key)),
        "Customer not found.",
        404,
      );
      await shop.change((state) => {
        state.customerNotes[key] = text(input.note, 2000);
      });
      return send(res, 200, shop.adminData());
    }
  }
  if (
    method === "POST" &&
    (path === "/api/account/register" || path === "/api/account/login")
  ) {
    throttle("customer", 18);
    const input = await body(req);
    const email = emailOf(input.email);
    const password = typeof input.password === "string" ? input.password : "";
    requireThat(
      emailValid(email) && password.length >= 10 && password.length <= 128,
      "Enter a valid email and a password of 10 to 128 characters.",
    );
    throttle("account:" + email, 6);
    if (supabase) {
      const signup = path.endsWith("/register");
      const name = text(input.name, 100);
      if (signup) requireThat(name, "Enter your name.");
      const auth = await supabase.request(
        signup ? "/auth/v1/signup" : "/auth/v1/token?grant_type=password",
        { email, password, ...(signup ? { data: { name } } : {}) },
      );
      attempts.delete("account:" + email);
      attempts.delete("customer");
      if (!auth.access_token)
        return send(res, 200, {
          ...accountResponse(null),
          providers: signInProviders,
          notice: "Check your email to confirm your account before signing in.",
        });
      return send(res, 200, {
        ...accountResponse(await authProfile(req, res, auth.user)),
        providers: signInProviders,
      });
    }
    let account;
    if (path.endsWith("/register")) {
      const name = text(input.name, 100);
      requireThat(name, "Enter your name.");
      requireThat(
        !shop.state.accounts.some((row) => row.email === email),
        "An account with that email already exists.",
        409,
      );
      const salt = randomBytes(20).toString("hex");
      const now = new Date().toISOString();
      account = {
        id: randomUUID(),
        name,
        email,
        phone: "",
        salt,
        password: passwordDigest(password, salt).toString("hex"),
        createdAt: now,
        lastLoginAt: now,
      };
      await shop.change((state) => state.accounts.push(account));
    } else {
      const record = shop.state.accounts.find((row) => row.email === email);
      const candidate = passwordDigest(
        password,
        record?.salt || "voxen-invalid-account",
      );
      requireThat(
        record &&
          timingSafeEqual(candidate, Buffer.from(record.password, "hex")),
        "Email or password is incorrect.",
        401,
      );
      account = await shop.change((state) => {
        const entry = state.accounts.find((row) => row.id === record.id);
        entry.lastLoginAt = new Date().toISOString();
        return entry;
      });
    }
    attempts.delete("account:" + email);
    attempts.delete("customer");
    startSession(req, res, "customer", account.id);
    return send(res, 200, accountResponse(account));
  }
  if (method === "POST" && path === "/api/account/logout") {
    signOut(req, res, "customer");
    return send(res, 200, {
      ...accountResponse(null),
      providers: signInProviders,
    });
  }
  if (method === "POST" && path === "/api/auth/google") {
    requireThat(signInProviders.google, "Google sign-in is unavailable.", 404);
    throttle("oauth", 20, 300);
    const state = randomBytes(32).toString("base64url");
    const verifier = randomBytes(48).toString("base64url");
    for (const [key, record] of oauth)
      if (record.expires < Date.now()) oauth.delete(key);
    oauth.set(state, { verifier, expires: Date.now() + 600_000 });
    const authorize = new URL("/auth/v1/authorize", supabase.url);
    authorize.searchParams.set("provider", "google");
    authorize.searchParams.set(
      "redirect_to",
      "http://" + req.headers.host + "/auth/callback",
    );
    authorize.searchParams.set(
      "code_challenge",
      digest(verifier).toString("base64url"),
    );
    authorize.searchParams.set("code_challenge_method", "s256");
    res.setHeader(
      "Set-Cookie",
      "voxen_oauth=" +
        state +
        "; HttpOnly; SameSite=Lax; Path=/auth/callback; Max-Age=600",
    );
    return send(res, 200, { url: authorize.href });
  }
  if (
    method === "POST" &&
    (path === "/api/auth/phone" || path === "/api/auth/verify")
  ) {
    requireThat(signInProviders.phone, "Phone sign-in is unavailable.", 404);
    const input = await body(req);
    const phone = text(input.phone, 18).replace(/[\s-]/g, "");
    requireThat(
      /^\+[1-9]\d{7,14}$/.test(phone),
      "Enter an international number, including country code.",
    );
    throttle("phone:" + phone, 8);
    if (path.endsWith("/phone")) {
      throttle("sms", 12, 600);
      await supabase.request("/auth/v1/otp", {
        phone,
        channel: "sms",
        create_user: true,
      });
      return send(res, 200, { sent: true });
    }
    const token = text(input.token, 12);
    requireThat(/^\d{6,8}$/.test(token), "Enter the code sent to your phone.");
    const auth = await supabase.request("/auth/v1/verify", {
      phone,
      token,
      type: "sms",
    });
    return send(res, 200, {
      ...accountResponse(await authProfile(req, res, auth.user)),
      providers: signInProviders,
    });
  }
  if (method === "POST" && path === "/api/quote") {
    throttle("quote", 100, 60);
    const { items, subtotal, discount, total, code } = shop.quote(
      await body(req),
    );
    return send(res, 200, { items, subtotal, discount, total, code });
  }
  if (method === "POST" && path === "/api/orders") {
    throttle("orders", 45, 60);
    const input = await body(req);
    const account = accountFor(req);
    const order = await shop.createOrder(
      input,
      account,
      sourceOf(input.attribution),
    );
    return send(res, 201, publicOrder(order));
  }
  return send(res, 404, { error: "Page not found." });
}

async function oauthCallback(req, res, url) {
  const state = req.headers.cookie?.match(
    /(?:^|;\s*)voxen_oauth=([A-Za-z0-9_-]+)/,
  )?.[1];
  const attempt = oauth.get(state);
  oauth.delete(state);
  const code = url.searchParams.get("code");
  const headers = {
    "Cache-Control": "no-store",
    Location: "/#Account?signin=error",
  };
  try {
    requireThat(
      attempt?.expires >= Date.now() && code,
      "This sign-in expired.",
    );
    const auth = await supabase.request("/auth/v1/token?grant_type=pkce", {
      auth_code: code,
      code_verifier: attempt.verifier,
    });
    await authProfile(req, res, auth.user);
    headers.Location = "/#Account";
  } catch {
    /* The account page can start a fresh sign-in. */
  }
  const cleared =
    "voxen_oauth=; HttpOnly; SameSite=Lax; Path=/auth/callback; Max-Age=0";
  res.setHeader(
    "Set-Cookie",
    [res.getHeader("Set-Cookie"), cleared].filter(Boolean),
  );
  res.writeHead(303, headers).end();
}

const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
};
function staticFile(req, res, path) {
  requireThat(
    req.method === "GET" || req.method === "HEAD",
    "Method not allowed.",
    405,
  );
  const decoded = decodeURIComponent(path);
  requireThat(
    !decoded.includes("\\") &&
      !decoded.split("/").some((part) => part.startsWith(".")),
    "Page not found.",
    404,
  );
  const filename =
    decoded === "/"
      ? "/index.html"
      : decoded === "/admin" || decoded === "/admin/"
        ? "/admin.html"
        : decoded.endsWith("/")
          ? decoded + "index.html"
          : decoded;
  const file = resolve(dist, "." + filename);
  if (
    !decoded.endsWith("/") &&
    file.startsWith(dist + sep) &&
    existsSync(resolve(file, "index.html")) &&
    statSync(resolve(file, "index.html")).isFile()
  ) {
    res.writeHead(301, { Location: path + "/" }).end();
    return;
  }
  const type = mime[extname(file)];
  if (
    !file.startsWith(dist + sep) ||
    !type ||
    !existsSync(file) ||
    !statSync(file).isFile()
  )
    return send(res, 404, { error: "Page not found." });
  res.writeHead(200, {
    "Content-Type": type,
    "Cache-Control": filename.startsWith("/assets/")
      ? "public, max-age=31536000, immutable"
      : "no-cache",
  });
  if (req.method === "HEAD") return res.end();
  const stream = createReadStream(file);
  stream.on("error", () => res.destroy());
  stream.pipe(res);
}
const hosts = new Set(["127.0.0.1:" + port, "localhost:" + port]);
if (hosted) hosts.add(new URL(publicOrigin).host);
createServer(async (req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  try {
    const host = req.headers.host;
    requireThat(hosts.has(host), "Use the local Voxen address.", 403);
    requireThat(
      !req.headers.origin || req.headers.origin === (hosted ? publicOrigin : "http://" + host),
      "This request must come from Voxen.",
      403,
    );
    requireThat(
      req.headers["sec-fetch-site"] !== "cross-site" ||
        (req.method === "GET" && !req.url.startsWith("/api/")),
      "This request must come from Voxen.",
      403,
    );
    const url = new URL(req.url, "http://" + host);
    if (
      url.pathname === "/auth/callback" &&
      req.method === "GET" &&
      signInProviders.google
    )
      await oauthCallback(req, res, url);
    else if (url.pathname.startsWith("/api/")) await api(req, res, url);
    else staticFile(req, res, url.pathname);
  } catch (error) {
    if (res.headersSent) return res.destroy();
    if (!(error instanceof ShopError)) console.error(error.message);
    send(res, error instanceof ShopError ? error.status : 500, {
      error:
        error instanceof ShopError
          ? error.message
          : "Voxen could not complete this request.",
    });
  }
}).listen(port, hosted ? "0.0.0.0" : "127.0.0.1", () => {
  console.log(
    "Voxen storefront http://127.0.0.1:" +
      port +
      " and admin /admin · " +
      (supabase ? "Supabase" : "local data"),
  );
  if (!adminOverride)
    console.log("The local admin password is in " + passwordPath);
});
