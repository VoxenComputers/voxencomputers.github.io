import { ShopError } from "./commerce-store.mjs";
import pg from "pg";
import { readFileSync } from "node:fs";

function recordChanges(previous, next) {
  return Object.fromEntries(
    Object.entries(next).filter(
      ([key, value]) => JSON.stringify(previous[key]) !== JSON.stringify(value),
    ),
  );
}

function rowChanges(previous, next) {
  return Object.values(
    recordChanges(
      Object.fromEntries(previous.map((row) => [row.id, row])),
      Object.fromEntries(next.map((row) => [row.id, row])),
    ),
  );
}

export class SupabaseBridge {
  constructor(url, key) {
    this.url = new URL(url);
    if (
      this.url.protocol !== "https:" ||
      !/^[a-z0-9]+\.supabase\.co$/.test(this.url.hostname) ||
      this.url.username ||
      this.url.password
    ) {
      throw new Error(
        "Set VOXEN_SUPABASE_URL to the HTTPS project URL from your Supabase dashboard.",
      );
    }
    this.secret = key;
  }

  async request(path, input, bearer, method = "POST") {
    const headers = { apikey: this.secret, "Content-Type": "application/json" };
    if (bearer || this.secret.startsWith("eyJ"))
      headers.Authorization = "Bearer " + (bearer || this.secret);
    const response = await fetch(new URL(path, this.url), {
      method,
      headers,
      body: input == null ? undefined : JSON.stringify(input),
      signal: AbortSignal.timeout(12000),
      redirect: "error",
    });
    const value = await response.json().catch(() => null);
    if (!response.ok) {
      if (path.startsWith("/auth/") && response.status < 500) {
        const message =
          value?.msg ||
          value?.message ||
          value?.error_description ||
          "Supabase could not complete sign-in.";
        throw new ShopError(message, Math.min(response.status, 499));
      }
      throw new ShopError(
        "Supabase could not complete the database request (HTTP " +
          response.status +
          ").",
        503,
      );
    }
    return value;
  }
  rpc(name, input = {}) {
    return this.request("/rest/v1/rpc/" + name, input);
  }
  async start(products) {
    const stored = await this.rpc("voxen_catalog_read");
    if (stored.length) return stored;
    await this.rpc("voxen_catalog_seed", { products });
    return this.rpc("voxen_catalog_read");
  }
  read() {
    return this.rpc("voxen_state_read");
  }
  commit(revision, previous, next) {
    return this.rpc("voxen_state_commit", {
      expected_revision: revision,
      changes: {
        edits: recordChanges(previous.edits, next.edits),
        coupons: rowChanges(previous.coupons, next.coupons),
        orders: rowChanges(previous.orders, next.orders),
        accounts: rowChanges(previous.accounts, next.accounts),
        customerNotes: recordChanges(
          previous.customerNotes,
          next.customerNotes,
        ),
      },
    });
  }
}

const databaseCalls = {
  voxen_catalog_read: ["select public.voxen_catalog_read() as value", () => []],
  voxen_catalog_seed: [
    "select public.voxen_catalog_seed($1::jsonb) as value",
    ({ products }) => [JSON.stringify(products)],
  ],
  voxen_state_read: ["select public.voxen_state_read() as value", () => []],
  voxen_state_commit: [
    "select public.voxen_state_commit($1::bigint,$2::jsonb) as value",
    ({ expected_revision, changes }) => [
      expected_revision,
      JSON.stringify(changes),
    ],
  ],
};

export class SupabaseDatabase extends SupabaseBridge {
  constructor(url, key, databaseUrl) {
    super(url, key);
    const target = new URL(databaseUrl);
    if (
      !["postgresql:", "postgres:"].includes(target.protocol) ||
      !/^(?:db\.[a-z0-9]+\.supabase\.co|aws-[0-9]+-[a-z0-9-]+\.pooler\.supabase\.com)$/.test(
        target.hostname,
      ) ||
      (target.hostname.startsWith("db.") &&
        target.hostname.slice(3) !== this.url.hostname) ||
      (target.hostname.endsWith("pooler.supabase.com") &&
        !decodeURIComponent(target.username).endsWith(
          "." + this.url.hostname.split(".")[0],
        ))
    ) {
      throw new Error(
        "Use the PostgreSQL connection URL for the selected Supabase project.",
      );
    }
    const { Pool } = pg;
    this.pool = new Pool({
      host: target.hostname,
      port: Number(target.port || "5432"),
      database: target.pathname.slice(1) || "postgres",
      user: decodeURIComponent(target.username),
      password: decodeURIComponent(target.password),
      ssl: {
        rejectUnauthorized: true,
        servername: target.hostname,
        ...(process.env.VOXEN_SUPABASE_DATABASE_CA
          ? { ca: readFileSync(process.env.VOXEN_SUPABASE_DATABASE_CA, "utf8") }
          : {}),
      },
      connectionTimeoutMillis: 8000,
      max: 4,
    });
    this.pool.on("error", (error) =>
      console.error("Supabase pool connection error:", error.code || "network"),
    );
  }
  async rpc(name, input = {}) {
    const [statement, values] = databaseCalls[name];
    try {
      const result = await this.pool.query(statement, values(input));
      const value = result.rows[0].value;
      return name === "voxen_state_commit" && value !== null
        ? Number(value)
        : value;
    } catch (error) {
      throw new ShopError(
        "The Supabase database could not complete the request (" +
          (error.code || "connection") +
          ").",
        503,
      );
    }
  }
}
