import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  LayoutDashboard,
  LockKeyhole,
  LogOut,
  Menu,
  Package,
  Plus,
  Search,
  ShoppingBag,
  Tag,
  Users,
  X,
} from "lucide-react";
import { commerce, rupees, shortDate } from "./commerce";
import { Editor, Pill } from "./admin-editor";
import {
  blankCoupon,
  blankProduct,
  couponStatus,
  customersOf,
  dateKey,
  productStatus,
} from "./admin-types";
import type {
  Customer,
  Coupon,
  Data,
  Order,
  Product,
  Selection,
} from "./admin-types";
import "@fontsource-variable/inter";
import "./admin.css";

const sections = [
  {
    name: "Overview",
    icon: LayoutDashboard,
    detail: "Follow activity across your store.",
  },
  {
    name: "Orders",
    icon: ShoppingBag,
    detail: "Manage enquiries, fulfillment and payment status.",
  },
  {
    name: "Products",
    icon: Package,
    detail: "Manage the catalog, product details and inventory.",
  },
  {
    name: "Customers",
    icon: Users,
    detail: "Browse registered accounts and guest enquiries.",
  },
  {
    name: "Discounts",
    icon: Tag,
    detail: "Create coupon codes and manage how they’re redeemed.",
  },
] as const;
type Section = (typeof sections)[number]["name"];
const route = () =>
  sections.find(
    (item) => item.name.toLowerCase() === location.hash.slice(1).toLowerCase(),
  )?.name ?? "Overview";
const matches = (row: string, query: string) =>
  query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .every((word) => row.toLowerCase().includes(word));

function Login({ loaded }: { loaded: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await commerce(
        "admin/login",
        Object.fromEntries(new FormData(event.currentTarget)),
      );
      await loaded();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="login-shell">
      <div className="login-brand">
        <img src="/Logo.webp" alt="Voxen Computers" />
        <span>Store operations</span>
      </div>
      <form onSubmit={submit} className="admin-login admin-panel">
        <div className="admin-login-mark">
          <LockKeyhole aria-hidden="true" />
        </div>
        <h1>Sign in to Voxen Admin</h1>
        <p>Manage your catalog, orders, customers and discounts.</p>
        <label>
          Admin password
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            required
            autoFocus
          />
        </label>
        {error && (
          <p className="admin-error" role="alert">
            {error}
          </p>
        )}
        <button className="admin-primary" type="submit" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"} <ArrowRight size={17} />
        </button>
      </form>
      <a href="/">
        <ArrowLeft size={16} /> Go to storefront
      </a>
    </main>
  );
}

type Column<T> = {
  title: string;
  amount?: boolean;
  cell: (row: T) => React.ReactNode;
};
function Grid<T>({
  name,
  rows,
  columns,
  identify,
  empty = "No records match these filters.",
}: {
  name: string;
  rows: T[];
  columns: Column<T>[];
  identify: (row: T) => string;
  empty?: string;
}) {
  if (!rows.length)
    return (
      <div className="admin-empty">
        <Package size={26} aria-hidden="true" />
        <p>{empty}</p>
      </div>
    );
  return (
    <div className="table-scroll">
      <table aria-label={name}>
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column.title}
                scope="col"
                className={column.amount ? "amount" : undefined}
              >
                {column.title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={identify(row)}>
              {columns.map((column) => (
                <td
                  key={column.title}
                  className={column.amount ? "amount" : undefined}
                >
                  {column.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TablePage<T>({
  name,
  rows,
  columns,
  identify,
  searchable,
  empty,
  statuses,
  getStatus,
  children,
}: {
  name: string;
  rows: T[];
  columns: Column<T>[];
  identify: (row: T) => string;
  searchable: (row: T) => string;
  empty: string;
  statuses: string[];
  getStatus: (row: T) => string;
  children?: React.ReactNode;
}) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(0);
  const filtered = rows.filter(
    (row) =>
      (!status || status === getStatus(row)) && matches(searchable(row), query),
  );
  const pageSize = 15;
  const offset =
    Math.min(page, Math.max(0, Math.ceil(filtered.length / pageSize) - 1)) *
    pageSize;
  const end = Math.min(offset + pageSize, filtered.length);
  return (
    <section className="admin-panel table-panel">
      {children}
      <div className="list-controls">
        <label className="admin-search">
          <Search size={17} aria-hidden="true" />
          <input
            type="search"
            aria-label={"Search " + name.toLowerCase()}
            placeholder={"Search " + name.toLowerCase()}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(0);
            }}
          />
        </label>
        <select
          aria-label={name + " status"}
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(0);
          }}
        >
          <option value="">All statuses</option>
          {statuses.map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
      </div>
      <Grid
        name={name}
        rows={filtered.slice(offset, end)}
        columns={columns}
        identify={identify}
        empty={empty}
      />
      <div className="admin-pagination">
        <small>
          {filtered.length ? offset + 1 : 0}–{end} of {filtered.length}
        </small>
        <div>
          <button
            type="button"
            aria-label="Previous page"
            disabled={!offset}
            onClick={() => setPage(offset / pageSize - 1)}
          >
            <ChevronLeft size={18} />
          </button>
          <button
            type="button"
            aria-label="Next page"
            disabled={end === filtered.length}
            onClick={() => setPage(offset / pageSize + 1)}
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </div>
    </section>
  );
}

const orderColumns = (select: (item: Selection) => void): Column<Order>[] => [
  {
    title: "Order",
    cell: (row) => (
      <button
        className="table-link"
        onClick={() => select({ type: "order", value: row })}
      >
        {row.number}
        <small>{shortDate(row.createdAt)}</small>
      </button>
    ),
  },
  {
    title: "Customer",
    cell: (row) => (
      <>
        {row.customer.name}
        <small>{row.customer.email}</small>
      </>
    ),
  },
  { title: "Status", cell: (row) => <Pill value={row.status} /> },
  {
    title: "Source",
    cell: (row) => (
      <>
        {row.source.source}
        <small>{row.source.channel}</small>
      </>
    ),
  },
  {
    title: "Total",
    amount: true,
    cell: (row) => (
      <>
        {rupees(row.total)}
        <small>{row.payment}</small>
      </>
    ),
  },
];

function Overview({
  data,
  select,
}: {
  data: Data;
  select: (item: Selection) => void;
}) {
  const active = data.products.filter((p) => !p.archived);
  const metrics = [
    {
      name: "Open orders",
      value: data.orders.filter(
        (row) => !["Delivered", "Cancelled"].includes(row.status),
      ).length,
      note: "Enquiries and orders in progress",
      icon: ShoppingBag,
      section: "orders",
    },
    {
      name: "Paid sales",
      value: rupees(
        data.orders.reduce(
          (total, row) =>
            row.payment === "Paid" && row.status !== "Cancelled"
              ? total + row.total
              : total,
          0,
        ),
      ),
      note: "Total marked paid",
      icon: Activity,
      section: "orders",
    },
    {
      name: "Active products",
      value: active.length,
      note:
        active.filter((row) => row.type === "PC component").length +
        " PC components included",
      icon: Package,
      section: "products",
    },
    {
      name: "Customer accounts",
      value: data.accounts.length,
      note: customersOf(data).length + " contacts recorded",
      icon: Users,
      section: "customers",
    },
  ];
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(Date.now() - (6 - index) * 86400_000);
    const key = dateKey(date);
    return {
      key,
      label: new Intl.DateTimeFormat("en-IN", {
        weekday: "short",
        timeZone: "Asia/Kolkata",
      }).format(date),
      orders: data.orders.filter(
        (row) => dateKey(new Date(row.createdAt)) === key,
      ).length,
    };
  });
  const max = Math.max(1, ...days.map((day) => day.orders));
  return (
    <>
      <section className="admin-metrics" aria-label="Store metrics">
        {metrics.map(({ name, value, note, icon: Icon, section }) => (
          <a href={"#" + section} className="admin-panel metric" key={name}>
            <div>
              <span className="metric-icon">
                <Icon size={19} aria-hidden="true" />
              </span>
              <ArrowUpRight size={16} aria-hidden="true" />
            </div>
            <h2>{name}</h2>
            <strong>{value}</strong>
            <p>{note}</p>
          </a>
        ))}
      </section>
      <div className="overview-grid">
        <section className="admin-panel activity-panel">
          <div className="panel-heading">
            <div>
              <h2>Order activity</h2>
              <p>Enquiries received over the last seven days</p>
            </div>
            <span className="period">7 days</span>
          </div>
          <div
            className="activity-chart"
            role="img"
            aria-label={days
              .map((day) => day.label + " " + day.orders)
              .join(", ")}
          >
            {days.map((day) => (
              <div className="activity-column" key={day.key}>
                <span>{day.orders}</span>
                <i
                  style={{ height: Math.max(3, (day.orders / max) * 103) }}
                  aria-hidden="true"
                />
                <small>{day.label}</small>
              </div>
            ))}
          </div>
        </section>
        <section className="admin-panel quick-panel">
          <div className="panel-heading">
            <div>
              <h2>Store shortcuts</h2>
              <p>Open a common task</p>
            </div>
          </div>
          <button
            onClick={() => select({ type: "product", value: blankProduct() })}
          >
            <Package size={20} />
            <span>Add product</span>
            <ChevronRight size={18} />
          </button>
          <button
            onClick={() => select({ type: "coupon", value: blankCoupon() })}
          >
            <Tag size={20} />
            <span>Create discount</span>
            <ChevronRight size={18} />
          </button>
          <a href="#orders">
            <ShoppingBag size={20} />
            <span>Review orders</span>
            <ChevronRight size={18} />
          </a>
        </section>
      </div>
      <section className="admin-panel recent-panel">
        <div className="panel-heading">
          <div>
            <h2>Recent orders</h2>
            <p>The latest enquiries from your storefront</p>
          </div>
          <a href="#orders" className="admin-button">
            View orders <ArrowRight size={15} />
          </a>
        </div>
        <Grid
          name="Recent orders"
          rows={data.orders.slice(0, 5)}
          columns={orderColumns(select)}
          identify={(row) => row.id}
          empty="New enquiries will appear here."
        />
      </section>
    </>
  );
}

function Products({
  data,
  select,
}: {
  data: Data;
  select: (item: Selection) => void;
}) {
  const [scope, setScope] = useState("");
  const columns: Column<Product>[] = [
    {
      title: "Product",
      cell: (p) => (
        <button
          className="table-product"
          onClick={() => select({ type: "product", value: p })}
        >
          <span className="thumb">
            {p.thumbnail ? (
              <img loading="lazy" src={p.thumbnail} alt="" />
            ) : (
              <Package size={19} />
            )}
          </span>
          <span>
            <strong>{p.title || p.name}</strong>
            <small>
              {p.brand} · {p.id}
            </small>
          </span>
        </button>
      ),
    },
    { title: "Status", cell: (p) => <Pill value={productStatus(p)} /> },
    { title: "Category", cell: (p) => p.kind },
    {
      title: "In stock",
      cell: (p) =>
        p.stock == null ? "Untracked" : p.stock.toLocaleString("en-IN"),
    },
    { title: "Price", amount: true, cell: (p) => rupees(p.price) },
  ];
  return (
    <TablePage
      key={scope}
      name="Products"
      rows={data.products.filter((p) => !scope || scope === p.type)}
      columns={columns}
      identify={(p) => p.id}
      searchable={(p) =>
        [p.name, p.title, p.brand, p.kind, p.id, p.specs].join(" ")
      }
      statuses={["Active", "Out of stock", "Archived"]}
      getStatus={productStatus}
      empty="No products match these filters."
    >
      <div className="admin-tabs" aria-label="Product scope">
        {[
          ["", "All products"],
          ["Storefront", "Storefront"],
          ["PC component", "PC components"],
        ].map(([key, label]) => (
          <button
            key={key}
            aria-pressed={scope === key}
            onClick={() => setScope(key)}
          >
            {label}{" "}
            <small>
              {data.products.filter((p) => !key || p.type === key).length}
            </small>
          </button>
        ))}
      </div>
    </TablePage>
  );
}

function Customers({
  data,
  select,
}: {
  data: Data;
  select: (item: Selection) => void;
}) {
  const status = (row: Customer) => (row.account ? "Registered" : "Guest");
  const columns: Column<Customer>[] = [
    {
      title: "Customer",
      cell: (row) => (
        <button
          className="table-link"
          onClick={() => select({ type: "customer", value: row })}
        >
          {row.name}
          <small>{row.email}</small>
        </button>
      ),
    },
    { title: "Account", cell: (row) => <Pill value={status(row)} /> },
    { title: "Phone", cell: (row) => row.phone || "—" },
    { title: "Orders", cell: (row) => row.orders.length },
    {
      title: "Last sign-in",
      cell: (row) => shortDate(row.account?.lastLoginAt || ""),
    },
  ];
  return (
    <TablePage
      name="Customers"
      rows={customersOf(data)}
      columns={columns}
      identify={(row) => row.account?.id || row.email}
      searchable={(row) => [row.name, row.email, row.phone].join(" ")}
      statuses={["Registered", "Guest"]}
      getStatus={status}
      empty="New accounts and order contacts will appear here."
    />
  );
}

function Discounts({
  data,
  select,
}: {
  data: Data;
  select: (item: Selection) => void;
}) {
  const today = dateKey(new Date());
  const status = (row: Coupon) => couponStatus(row, today);
  const columns: Column<Coupon>[] = [
    {
      title: "Code",
      cell: (row) => (
        <button
          className="table-link"
          onClick={() => select({ type: "coupon", value: row })}
        >
          {row.code}
        </button>
      ),
    },
    { title: "Status", cell: (row) => <Pill value={status(row)} /> },
    {
      title: "Discount",
      cell: (row) =>
        row.type === "Percent" ? row.value + "%" : rupees(row.value),
    },
    {
      title: "Redemptions",
      cell: (row) =>
        data.orders.filter(
          (order) => order.couponId === row.id && order.status !== "Cancelled",
        ).length + (row.limit ? " / " + row.limit : ""),
    },
    { title: "End date", cell: (row) => shortDate(row.ends) },
  ];
  return (
    <TablePage
      name="Discounts"
      rows={data.coupons}
      columns={columns}
      identify={(row) => row.id}
      searchable={(row) => row.code + " " + row.type}
      statuses={["Active", "Disabled", "Scheduled", "Ended"]}
      getStatus={status}
      empty="Create your first coupon code to get started."
    />
  );
}

function Admin() {
  const [auth, setAuth] = useState<
    "checking" | "signed-out" | "ready" | "offline"
  >("checking");
  const [data, setData] = useState<Data | null>(null);
  const [section, setSection] = useState<Section>(route);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [navOpen, showNav] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  async function load() {
    setData(await commerce<Data>("admin/data"));
    setAuth("ready");
  }
  function select(item: Selection) {
    setError("");
    setSelection(item);
  }
  useEffect(() => {
    commerce<{ authenticated: boolean }>("admin/session")
      .then((session) =>
        session.authenticated ? load() : setAuth("signed-out"),
      )
      .catch(() => setAuth("offline"));
    function navigate() {
      setSection(route());
      showNav(false);
      window.scrollTo(0, 0);
    }
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);
  useEffect(() => {
    if (auth !== "ready" || selection) return;
    const refresh = () => {
      if (!document.hidden) void load().catch(() => {});
    };
    document.addEventListener("visibilitychange", refresh);
    const timer = setInterval(refresh, 15000);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      clearInterval(timer);
    };
  }, [auth, selection]);
  async function save(path: string, input: object) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      setData(await commerce<Data>("admin/" + path, input));
      setSelection(null);
      setNotice("Changes saved.");
      if (typeof BroadcastChannel !== "undefined") {
        const channel = new BroadcastChannel("voxen-commerce");
        channel.postMessage("catalog-updated");
        channel.close();
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function signOut() {
    try {
      await commerce("admin/logout", {});
      setData(null);
      setAuth("signed-out");
    } catch (err) {
      setNotice((err as Error).message);
    }
  }
  if (auth === "checking")
    return (
      <main className="login-shell">
        <div
          className="admin-loading"
          role="status"
          aria-label="Loading Voxen Admin"
        >
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} />
          ))}
        </div>
      </main>
    );
  if (auth === "offline")
    return (
      <main className="login-shell">
        <section className="admin-panel admin-login">
          <h1>Voxen Admin is offline</h1>
          <p>Open the commerce server and refresh this page.</p>
          <button className="admin-primary" onClick={() => location.reload()}>
            Try again
          </button>
        </section>
      </main>
    );
  if (auth !== "ready" || !data) return <Login loaded={load} />;

  return (
    <div className="admin-app">
      <aside className={"admin-sidebar" + (navOpen ? " nav-open" : "")}>
        <a className="workspace-brand" href="#overview">
          <img src="/Favicon.webp" alt="" />
          <span>
            <strong>Voxen</strong>
            <small>Commerce admin</small>
          </span>
        </a>
        <nav aria-label="Admin navigation">
          {sections.map(({ name, icon: Icon }) => (
            <a
              href={"#" + name.toLowerCase()}
              aria-current={section === name ? "page" : undefined}
              key={name}
            >
              <Icon size={20} aria-hidden="true" />
              {name}
            </a>
          ))}
        </nav>
        <div className="sidebar-end">
          <a href="/" target="_blank" rel="noopener noreferrer">
            <ExternalLink size={18} /> View storefront
          </a>
          <button onClick={signOut}>
            <LogOut size={18} /> Sign out
          </button>
        </div>
      </aside>
      <div className="admin-workspace">
        <header className="admin-top">
          <button
            className="mobile-nav icon-button"
            aria-label={navOpen ? "Close navigation" : "Open navigation"}
            aria-expanded={navOpen}
            onClick={() => showNav(!navOpen)}
          >
            {navOpen ? <X /> : <Menu />}
          </button>
          <span className="workspace-name">
            Voxen Computers <ChevronRight size={15} aria-hidden="true" />{" "}
            <strong>{section}</strong>
          </span>
          <div className="admin-top-right">
            <span className="connection">
              <i /> Connected workspace
            </span>
            <span className="avatar" title="Store administrator">
              VX
            </span>
          </div>
        </header>
        <main className="admin-content">
          <div className="page-heading">
            <div>
              <h1>{section === "Overview" ? "Store overview" : section}</h1>
              <p>{sections.find((item) => item.name === section)?.detail}</p>
            </div>
            {section === "Products" && (
              <button
                className="admin-primary"
                onClick={() =>
                  select({ type: "product", value: blankProduct() })
                }
              >
                <Plus size={18} /> Add product
              </button>
            )}
            {section === "Discounts" && (
              <button
                className="admin-primary"
                onClick={() => select({ type: "coupon", value: blankCoupon() })}
              >
                <Plus size={18} /> Create discount
              </button>
            )}
            {section === "Overview" && (
              <span className="overview-date">
                {shortDate(new Date().toISOString())}
              </span>
            )}
          </div>
          {notice && (
            <div className="admin-notice" role="status">
              {notice}
              <button
                type="button"
                aria-label="Dismiss update"
                className="icon-button"
                onClick={() => setNotice("")}
              >
                <X size={16} />
              </button>
            </div>
          )}
          {section === "Overview" && <Overview data={data} select={select} />}
          {section === "Products" && <Products data={data} select={select} />}
          {section === "Orders" && (
            <TablePage
              name="Orders"
              rows={data.orders}
              columns={orderColumns(select)}
              identify={(row) => row.id}
              searchable={(row) =>
                [
                  row.number,
                  row.customer.name,
                  row.customer.email,
                  row.customer.phone,
                  row.source.source,
                  row.source.channel,
                ].join(" ")
              }
              statuses={Object.keys(data.statuses)}
              getStatus={(row) => row.status}
              empty="New enquiries will appear here."
            />
          )}
          {section === "Customers" && <Customers data={data} select={select} />}
          {section === "Discounts" && <Discounts data={data} select={select} />}
        </main>
      </div>
      {selection && (
        <Editor
          selection={selection}
          data={data}
          close={() => setSelection(null)}
          save={save}
          busy={busy}
          error={error}
        />
      )}
    </div>
  );
}

createRoot(document.getElementById("admin-root")!).render(<Admin />);
