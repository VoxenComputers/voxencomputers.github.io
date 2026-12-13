import React, { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Cpu,
  Headphones,
  Heart,
  Package,
  Pencil,
  ReceiptText,
  RotateCcw,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { captureAttribution, commerce, rupees, shortDate } from "./commerce";
import type { AccountData, LineInput, PublicOrder, Quote } from "./commerce";
import {
  auth,
  browserAccount,
  callbackUrl,
  deleteAccount,
  googleEnabled,
  updateBrowserProfile,
} from "./storefront-auth";
import { pageHref } from "./storefront-routes.mjs";
import "./storefront-commerce.css";

const whatsapp = (message: string) =>
  "https://wa.me/918849993205?text=" + encodeURIComponent(message);
const attribution = captureAttribution();

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "VX";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function syncHostedAccount(
  session: { access_token?: string; user?: { id: string } } | null,
  force = false,
) {
  if (!session?.access_token || !session.user?.id) return;
  try {
    if (!force && sessionStorage.getItem("voxen-synced-user") === session.user.id)
      return;
    sessionStorage.setItem("voxen-synced-user", session.user.id);
  } catch {}
  void fetch("https://voxen-admin.onrender.com/api/account/sync", {
    method: "POST",
    headers: { Authorization: "Bearer " + session.access_token },
  }).catch(() => {
    try {
      sessionStorage.removeItem("voxen-synced-user");
    } catch {}
  });
}

export function StoreAccount({
  connected,
  pending,
}: {
  connected: boolean;
  pending: boolean;
}) {
  const [data, setData] = useState<AccountData | null>(null);
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (pending) return;
    let active = true;
    const query = new URLSearchParams(location.search);
    const hash = new URLSearchParams(location.hash.slice(1));
    const callback =
      query.get("account") === "1" ||
      query.has("code") ||
      query.has("error") ||
      query.has("error_code");
    const failed =
      query.has("error") ||
      hash.has("error") ||
      location.search.includes("signin=error") ||
      location.hash.includes("signin=error");
    if (failed)
      setError(
        "This sign-in link expired or was cancelled. Try signing in again.",
      );
    const load = async () => {
      // The OAuth and email callback has its own browser session on the static site.
      if (connected && !callback) return commerce<AccountData>("account");
      const { data, error } = await (await auth()).getSession();
      if (error) throw error;
      syncHostedAccount(data.session);
      const account = browserAccount(data.session?.user ?? null);
      if (query.has("code") && !account.account && !failed)
        account.notice = "Sign in with your email and password to continue.";
      return account;
    };
    load()
      .then((result) => {
        if (active) setData(result);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active && callback) {
          const url = new URL(location.href);
          for (const key of [
            "account",
            "code",
            "error",
            "error_code",
            "error_description",
          ])
            url.searchParams.delete(key);
          if (url.pathname === "/" || hash.has("error")) url.pathname = "/account/";
          url.hash = "";
          history.replaceState(history.state, "", url);
        }
      });
    return () => {
      active = false;
    };
  }, [connected, pending]);

  async function signIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const input = Object.fromEntries(new FormData(event.currentTarget));
    try {
      if (connected) {
        setData(
          await commerce<AccountData>(
            register ? "account/register" : "account/login",
            input,
          ),
        );
      } else {
        const credentials = {
          email: String(input.email).trim(),
          password: String(input.password),
        };
        const client = await auth();
        const { data, error } = register
          ? await client.signUp({
              ...credentials,
              options: {
                data: { name: String(input.name).trim() },
                emailRedirectTo: callbackUrl(),
              },
            })
          : await client.signInWithPassword(credentials);
        if (error) throw error;
        syncHostedAccount(data.session);
        setData({
          ...browserAccount(data.session?.user ?? null),
          notice:
            register && !data.session
              ? "Check your email for the confirmation link."
              : undefined,
        });
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    setError("");
    try {
      if (connected) {
        setData(await commerce<AccountData>("account/logout", {}));
      } else {
        const { error } = await (await auth()).signOut({ scope: "local" });
        if (error) throw error;
        setData(browserAccount(null));
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function removeAccount() {
    setBusy(true);
    setError("");
    try {
      await deleteAccount();
      setData({
        ...browserAccount(null),
        notice: "Your account has been deleted.",
      });
      setConfirmDelete(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    setBusy(true);
    setError("");
    try {
      if (connected) {
        const result = await commerce<{ url: string }>("auth/google", {});
        location.assign(result.url);
        return;
      }
      if (!(await googleEnabled())) {
        setError(
          "Google sign-in is currently unavailable. Sign in with email to continue.",
        );
        return;
      }
      const { error } = await (
        await auth()
      ).signInWithOAuth({
        provider: "google",
        options: { redirectTo: callbackUrl() },
      });
      if (error) throw error;
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") || "").trim();
    const phone = String(form.get("phone") || "").trim();
    const city = String(form.get("city") || "").trim();
    const pincode = String(form.get("pincode") || "").trim();
    if (name.length < 2) {
      setError("Enter your full name.");
      return;
    }
    if (phone && !/^[+0-9()\s-]{7,20}$/.test(phone)) {
      setError("Enter a valid phone number.");
      return;
    }
    if (pincode && !/^\d{6}$/.test(pincode)) {
      setError("Enter a 6-digit PIN code.");
      return;
    }
    setBusy(true);
    try {
      if (connected) {
        setData(
          await commerce<AccountData>("account/profile", {
            name,
            phone,
            city,
            pincode,
          }),
        );
      } else {
        const result = await updateBrowserProfile({ name, phone, city, pincode });
        setData(result.account);
        syncHostedAccount(result.session, true);
      }
      setEditing(false);
      setNotice("Your profile changes have been saved.");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (pending)
    return (
      <div
        className="commerce-skeleton"
        role="status"
        aria-label="Loading account"
      />
    );
  const account = data?.account ?? null;
  const orders = data?.orders ?? [];
  const locationSummary = account
    ? [account.city, account.pincode].filter(Boolean).join(" · ")
    : "";
  return (
    <section className={"customer-commerce" + (account ? " account-hub" : "")}>
      <h1>{account ? "Your account" : "My account"}</h1>
      {error && (
        <p className="commerce-error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="account-notice" role="status">
          {notice}
        </p>
      )}
      {!data && !error ? (
        <div
          className="commerce-skeleton"
          role="status"
          aria-label="Loading account"
        />
      ) : account ? (
        <>
          <div className="commerce-box account-hero">
            <span className="account-avatar" aria-hidden="true">
              {initialsOf(account.name)}
            </span>
            <div className="account-identity">
              <h2>{account.name}</h2>
              <p>{account.email}</p>
              <small>
                Member since {shortDate(account.createdAt)}
                {locationSummary ? ` · ${locationSummary}` : ""}
              </small>
            </div>
            <button type="button" disabled={busy} onClick={signOut}>
              Sign out
            </button>
          </div>

          <div className="account-cards" aria-label="Account shortcuts">
            <a
              className="account-card"
              href="#account-orders"
              onClick={(event) => {
                event.preventDefault();
                document
                  .getElementById("account-orders")
                  ?.scrollIntoView({ behavior: "smooth" });
              }}
            >
              <Package aria-hidden="true" />
              <div>
                <h3>Your orders</h3>
                <p>
                  {orders.length
                    ? `${orders.length} saved order${orders.length === 1 ? "" : "s"} & enquiries`
                    : "Track orders, enquiries & invoices"}
                </p>
              </div>
            </a>
            <button
              type="button"
              className="account-card"
              onClick={() => {
                setEditing(true);
                setError("");
                setNotice("");
                document
                  .getElementById("account-profile")
                  ?.scrollIntoView({ behavior: "smooth" });
              }}
            >
              <ShieldCheck aria-hidden="true" />
              <div>
                <h3>Login &amp; security</h3>
                <p>Edit your name, mobile number &amp; PIN code</p>
              </div>
            </button>
            <a className="account-card" href={pageHref("Wishlist")}>
              <Heart aria-hidden="true" />
              <div>
                <h3>Saved &amp; compare</h3>
                <p>Review your wishlist and compare items</p>
              </div>
            </a>
            <a className="account-card" href={pageHref("Builder")}>
              <Cpu aria-hidden="true" />
              <div>
                <h3>Custom PC Builder</h3>
                <p>Pick parts and request a build quote</p>
              </div>
            </a>
            <a className="account-card" href={pageHref("Warranty")}>
              <RotateCcw aria-hidden="true" />
              <div>
                <h3>Warranty &amp; returns</h3>
                <p>1-year laptop warranty &amp; 15-day replacement</p>
              </div>
            </a>
            <a className="account-card" href={pageHref("Support")}>
              <Headphones aria-hidden="true" />
              <div>
                <h3>Customer support</h3>
                <p>Chat on WhatsApp or view laptop FAQs</p>
              </div>
            </a>
          </div>

          <section
            id="account-profile"
            className="commerce-box account-panel"
            aria-labelledby="profile-heading"
          >
            <div className="account-panel-head">
              <div>
                <h2 id="profile-heading">Login &amp; security</h2>
                <p>Manage your contact and delivery details.</p>
              </div>
              {!editing && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setEditing(true);
                    setError("");
                    setNotice("");
                  }}
                >
                  <Pencil size={15} aria-hidden="true" /> Edit
                </button>
              )}
            </div>

            {editing ? (
              <form className="account-edit-form" onSubmit={saveProfile}>
                <div className="commerce-fields">
                  <label>
                    Full name
                    <input
                      name="name"
                      defaultValue={account.name}
                      autoComplete="name"
                      minLength={2}
                      maxLength={100}
                      required
                    />
                  </label>
                  <label>
                    Mobile number
                    <input
                      name="phone"
                      type="tel"
                      defaultValue={account.phone}
                      autoComplete="tel"
                      placeholder="+91 98765 43210"
                      maxLength={32}
                    />
                  </label>
                  <label>
                    City
                    <input
                      name="city"
                      defaultValue={account.city || ""}
                      autoComplete="address-level2"
                      placeholder="Ahmedabad"
                      maxLength={80}
                    />
                  </label>
                  <label>
                    PIN code
                    <input
                      name="pincode"
                      inputMode="numeric"
                      pattern="[0-9]{6}"
                      defaultValue={account.pincode || ""}
                      autoComplete="postal-code"
                      placeholder="380001"
                      maxLength={6}
                    />
                  </label>
                </div>
                <div className="commerce-actions">
                  <button className="primary" type="submit" disabled={busy}>
                    {busy ? "Saving…" : "Save changes"}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setEditing(false);
                      setError("");
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <dl className="account-details-list">
                <div>
                  <dt>Name</dt>
                  <dd>{account.name}</dd>
                </div>
                <div>
                  <dt>Email</dt>
                  <dd>
                    {account.email}{" "}
                    <span className="account-badge">Verified</span>
                  </dd>
                </div>
                <div>
                  <dt>Mobile number</dt>
                  <dd>{account.phone || "Not added"}</dd>
                </div>
                <div>
                  <dt>Delivery location</dt>
                  <dd>{locationSummary || "Not added"}</dd>
                </div>
              </dl>
            )}
          </section>

          <section
            id="account-orders"
            className="commerce-box account-panel"
            aria-labelledby="orders-heading"
          >
            <div className="account-panel-head">
              <div>
                <h2 id="orders-heading">Your orders &amp; enquiries</h2>
                <p>
                  {orders.length
                    ? "Recent orders and quote enquiries placed with Voxen."
                    : "Track your quote enquiries or message Voxen for an update."}
                </p>
              </div>
              <a className="account-link" href={pageHref("All products")}>
                Browse products <ArrowRight size={15} aria-hidden="true" />
              </a>
            </div>
            {orders.length ? (
              <div className="account-orders-list">
                {orders.map((order) => (
                  <details
                    className="commerce-box customer-order"
                    key={order.number}
                  >
                    <summary>
                      <span>
                        {order.number} · {shortDate(order.createdAt)}
                      </span>
                      <strong>
                        {order.status} · {rupees(order.total)}
                      </strong>
                    </summary>
                    <ul>
                      {order.items.map((item) => (
                        <li key={item.id}>
                          {item.qty} × {item.name}
                        </li>
                      ))}
                    </ul>
                    {order.tracking && <p>Tracking {order.tracking}</p>}
                    <p>Payment {order.payment}</p>
                  </details>
                ))}
              </div>
            ) : (
              <div className="account-empty-orders">
                <p>
                  No orders recorded on this session yet. Enquiries sent via
                  WhatsApp or checkout appear here when placed while signed in.
                </p>
                <div className="commerce-actions">
                  <a className="primary" href={pageHref("All products")}>
                    Shop laptops &amp; PCs <ArrowRight size={16} />
                  </a>
                  <a
                    href={whatsapp(
                      `Hi Voxen Computers, I'd like to check on an enquiry for ${account.email}.`,
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Ask on WhatsApp
                  </a>
                </div>
              </div>
            )}
          </section>

          <div className="account-footer-actions">
            {connected ? (
              <a
                className="account-link"
                href={whatsapp(
                  "Hello Voxen Computers, I would like to request deletion of my account.",
                )}
              >
                Request account deletion
              </a>
            ) : confirmDelete ? (
              <div className="commerce-box account-form">
                <h2>Delete your account?</h2>
                <p>
                  Your login will be permanently deleted. Order and enquiry
                  records may be retained.
                </p>
                <div className="commerce-actions">
                  <button type="button" disabled={busy} onClick={removeAccount}>
                    Permanently delete account
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmDelete(false)}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className="account-link"
                disabled={busy}
                onClick={() => setConfirmDelete(true)}
              >
                Delete account
              </button>
            )}
          </div>
        </>
      ) : (
        <form className="commerce-box account-form" onSubmit={signIn}>
          <h2>{register ? "Create an account" : "Sign in"}</h2>
          {data?.notice && <p role="status">{data.notice}</p>}
          <button
            className="google-sign-in"
            type="button"
            onClick={google}
            disabled={busy}
          >
            <img src="/google-sign-in.png" alt="" width={20} height={20} />
            Continue with Google
          </button>
          <p className="account-divider">or use email</p>
          {register && (
            <label>
              Name
              <input name="name" autoComplete="name" required maxLength={100} />
            </label>
          )}
          <label>
            Email
            <input
              name="email"
              type="email"
              autoComplete="email"
              required
              maxLength={254}
            />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              autoComplete={register ? "new-password" : "current-password"}
              minLength={register ? 10 : undefined}
              maxLength={128}
              required
            />
          </label>
          <div className="commerce-actions">
            <button className="primary" type="submit" disabled={busy}>
              {busy ? "Please wait…" : register ? "Create account" : "Sign in"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setRegister(!register);
                setError("");
              }}
            >
              {register ? "Use an existing account" : "Create an account"}
            </button>
          </div>
          <p className="account-legal">
            Read our <a href={pageHref("Terms")}>Terms &amp; Conditions</a> and{" "}
            <a href={pageHref("Privacy")}>Privacy Policy</a>.
          </p>
        </form>
      )}
    </section>
  );
}

export function StoreCheckout({
  items,
  subtotal,
  channel,
  onPlaced,
  onRecorded,
}: {
  items: LineInput[];
  subtotal: number;
  channel: "Storefront" | "PC Builder";
  onPlaced: () => void;
  onRecorded: () => void;
}) {
  const [profile, setProfile] = useState<AccountData["account"]>(null);
  const [code, setCode] = useState("");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [order, setOrder] = useState<PublicOrder | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"quote" | "submit" | "">("");
  const requestId = useRef<string>(crypto.randomUUID());
  const cartSignature = JSON.stringify(items);
  useEffect(() => {
    commerce<AccountData>("account")
      .then((data) => setProfile(data.account))
      .catch(() => {});
  }, []);
  useEffect(() => {
    setQuote(null);
  }, [cartSignature]);

  async function applyCode() {
    setError("");
    setBusy("quote");
    try {
      setQuote(await commerce<Quote>("quote", { items, code }));
    } catch (err) {
      setQuote(null);
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy("submit");
    const input = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const placed = await commerce<PublicOrder>("orders", {
        ...input,
        items,
        code,
        requestId: requestId.current,
        attribution: { ...attribution, channel },
      });
      setOrder(placed);
      onRecorded();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  if (order) {
    const message = [
      "Hi Voxen Computers, I'd like to follow up on enquiry " +
        order.number +
        ".",
      ...order.items.map((item) => item.qty + " × " + item.name),
      order.code
        ? "Discount " + order.code + " · " + rupees(order.discount)
        : "",
      "Estimated total " + rupees(order.total),
    ]
      .filter(Boolean)
      .join("\n");
    return (
      <section className="commerce-box order-receipt">
        <ReceiptText aria-hidden="true" />
        <h2>Enquiry {order.number} received</h2>
        <p>
          Voxen will confirm availability and delivery. Estimated total{" "}
          <strong>{rupees(order.total)}</strong>.
        </p>
        <div className="commerce-actions">
          <a
            className="primary"
            href={whatsapp(message)}
            target="_blank"
            rel="noopener noreferrer"
          >
            Continue on WhatsApp <ArrowRight />
          </a>
          <button type="button" onClick={onPlaced}>
            Continue shopping
          </button>
        </div>
      </section>
    );
  }

  if (!items.length)
    return (
      <div className="commerce-box">
        <h2>Your cart is empty</h2>
        <a className="primary" href={pageHref("All products")}>
          Browse products
        </a>
      </div>
    );

  return (
    <form className="commerce-box checkout-form" onSubmit={submit}>
      <h2>Contact & delivery details</h2>
      <p>
        Save your enquiry with Voxen, then continue on WhatsApp if you’d like to
        talk through your order.
      </p>
      {!profile && (
        <a className="account-link" href={pageHref("Account")}>
          Sign in to keep a record of your orders
        </a>
      )}
      <div className="commerce-fields">
        <label>
          Name
          <input
            name="name"
            autoComplete="name"
            defaultValue={profile?.name || ""}
            key={"name-" + (profile?.id || "guest")}
            required
            maxLength={100}
          />
        </label>
        <label>
          Email
          <input
            name="email"
            type="email"
            autoComplete="email"
            defaultValue={profile?.email || ""}
            key={"email-" + (profile?.id || "guest")}
            readOnly={Boolean(profile?.email)}
            required
            maxLength={254}
          />
        </label>
        <label>
          Phone
          <input
            name="phone"
            type="tel"
            autoComplete="tel"
            defaultValue={profile?.phone || ""}
            minLength={8}
            maxLength={32}
            required
          />
        </label>
        <label>
          City
          <input
            name="city"
            autoComplete="address-level2"
            maxLength={100}
            required
          />
        </label>
        <label>
          PIN code
          <input
            name="pin"
            autoComplete="postal-code"
            inputMode="numeric"
            pattern="[0-9]{6}"
            required
          />
        </label>
        <label>
          Delivery address <small>Optional</small>
          <input name="address" autoComplete="street-address" maxLength={360} />
        </label>
      </div>
      <label>
        Order notes <small>Optional</small>
        <textarea name="notes" rows={3} maxLength={1000} />
      </label>
      <div className="commerce-coupon">
        <label>
          Coupon code
          <input
            value={code}
            onChange={(event) => {
              setCode(event.target.value.toUpperCase());
              setQuote(null);
            }}
            maxLength={32}
          />
        </label>
        <button
          type="button"
          onClick={applyCode}
          disabled={!code.trim() || Boolean(busy)}
        >
          {" "}
          {busy === "quote" ? "Checking…" : "Apply"}
        </button>
      </div>
      <dl className="commerce-total">
        <div>
          <dt>Subtotal</dt>
          <dd>{rupees(quote?.subtotal ?? subtotal)}</dd>
        </div>
        {quote?.discount ? (
          <div>
            <dt>Discount {quote.code}</dt>
            <dd>−{rupees(quote.discount)}</dd>
          </div>
        ) : null}
        <div>
          <dt>Estimated total</dt>
          <dd>{rupees(quote?.total ?? subtotal)}</dd>
        </div>
      </dl>
      {error && (
        <p role="alert" className="commerce-error">
          {error}
        </p>
      )}
      <button className="primary" type="submit" disabled={Boolean(busy)}>
        {busy === "submit" ? "Saving enquiry…" : "Submit order enquiry"}{" "}
        <ArrowRight />
      </button>
    </form>
  );
}
