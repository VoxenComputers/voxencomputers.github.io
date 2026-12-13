import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  Search,
  Heart,
  ShoppingCart,
  ArrowRight,
  ArrowLeft,
  ArrowLeftRight,
  Headphones,
  Menu,
  X,
  ChevronRight,
  Cpu,
  Plus,
  Minus,
  Trash2,
  Monitor,
  Laptop,
  Package,
  ShieldCheck,
  ClipboardCheck,
  RotateCcw,
  Mail,
  ArrowUp,
  UserRound,
} from "lucide-react";
import products from "./catalog.json";
import parts from "./part-index.json";
import productDetails from "./product-details.json";
import "./style.css";
import "./product-detail.css";
import images from "./galleries.json";
import { parseSearch } from "./catalog-search";
import { commerce } from "./commerce";
import type { LineInput } from "./commerce";
import { StoreAccount, StoreCheckout } from "./storefront-commerce";
import {
  isGamingLaptop,
  isPreownedCondition,
  isRefurbishedLaptop,
  pageHref,
  productCondition as resolveProductCondition,
  routeFromLocation,
  SITE_ORIGIN,
} from "./storefront-routes.mjs";
type Media = {
  photos: string[];
  illustrative?: boolean;
  condition?: string;
  source: string;
};
const galleries: Record<string, Media> = images;
function Gallery({ product }: { product: Product }) {
  const [active, setActive] = useState(0);
  const entry = galleries[product.id];
  const photos = product.image
    ? [product.image, ...(entry?.photos || [])]
    : entry.photos;
  const step = (d: number) =>
    setActive((i) => (i + d + photos.length) % photos.length);
  return (
    <section
      className="gallery"
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft") step(-1);
        if (event.key === "ArrowRight") step(1);
      }}
    >
      <div className="stage">
        <img
          key={photos[active]}
          src={photos[active]}
          alt={product.name + " view " + (active + 1)}
        />
        {photos.length > 1 && (
          <>
            <button aria-label="Previous photo" onClick={() => step(-1)}>
              <ArrowLeft />
            </button>
            <button aria-label="Next photo" onClick={() => step(1)}>
              <ArrowRight />
            </button>
          </>
        )}
      </div>
      {entry?.illustrative && !product.image && (
        <div className="photoNotice">
          <span>Illustrative photo. The exact model may differ.</span>
          <a
            href={chat(
              "please send unit photos for " +
                product.name +
                " (" +
                product.id +
                ")",
            )}
          >
            Request unit photos <ArrowRight />
          </a>
        </div>
      )}
      {photos.length > 1 && (
        <div className="thumbs">
          {photos.map((url, i) => (
            <button
              key={url}
              ref={(el) => {
                if (el && active === i)
                  el.parentElement.scrollLeft =
                    el.offsetLeft - el.parentElement.offsetWidth / 2 + 30;
              }}
              aria-label={"Photo " + (i + 1)}
              aria-pressed={active === i}
              onClick={() => setActive(i)}
            >
              <img src={url} alt="" />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

type Product = {
  id: string;
  name: string;
  brand: string;
  kind: string;
  specs: string;
  stock: number;
  condition: string;
  price: number | null;
  originalPrice?: number | null;
  image?: string;
  priceVariant?: string;
  specsNote?: string;
};

type ProductDetails = {
  name: string;
  specs: Record<string, string>;
  description?: string;
};

type Part = {
  id: string;
  name: string;
  category: string;
  price: number;
  originalPrice?: number | null;
};
type Catalog = {
  products: Product[];
  details: Record<string, ProductDetails>;
  parts: Part[];
};
const staticCatalog: Catalog = { products, details: productDetails, parts };
async function hostedCatalog<T>(path: "catalog" | "components"): Promise<T> {
  const response = await fetch("https://voxen-admin.onrender.com/api/" + path, {
    signal: AbortSignal.timeout(90000),
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Catalogue unavailable");
  return response.json();
}

function useCatalog() {
  const [data, setData] = useState<Catalog | null>(null);
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    let mounted = true;
    let latest = 0;
    async function refresh() {
      const request = ++latest;
      try {
        const catalog = await commerce<Catalog>("catalog");
        if (mounted && request === latest) {
          setData(catalog);
          setConnected(true);
        }
      } catch {
        if (mounted && request === latest)
          setData((previous) => previous ?? staticCatalog);
        try {
          const catalog = await hostedCatalog<Catalog>("catalog");
          if (mounted && request === latest) setData(catalog);
        } catch {
          if (mounted && request === latest)
            setData((previous) => previous ?? staticCatalog);
        }
      }
    }
    void refresh();
    const channel =
      typeof BroadcastChannel === "undefined"
        ? null
        : new BroadcastChannel("voxen-commerce");
    if (channel) channel.onmessage = () => void refresh();
    window.addEventListener("focus", refresh);
    return () => {
      mounted = false;
      channel?.close();
      window.removeEventListener("focus", refresh);
    };
  }, []);
  return { data, connected };
}

function CatalogSkeleton({
  category = false,
  count = 4,
}: {
  category?: boolean;
  count?: number;
}) {
  return (
    <div
      className={
        "gridcards catalog-skeleton" + (category ? " category-grid" : "")
      }
      role="status"
      aria-label="Loading products"
    >
      {Array.from({ length: count }, (_, i) => (
        <article key={i} aria-hidden="true">
          <i />
          <span />
          <span />
          <span />
        </article>
      ))}
    </div>
  );
}

function ProductInformation({
  product,
  details,
}: {
  product: Product;
  details?: ProductDetails;
}) {
  const specs = details?.specs ?? {
    Brand: product.brand,
    Model: product.name,
    Configuration: product.specs,
  };
  const get = (key: string) => specs[key];
  const about = [
    [
      "Processor & memory",
      [
        get("Processor"),
        get("CPU details"),
        get("Memory") && get("Memory") + " RAM",
      ],
    ],
    [
      "Storage",
      [
        get("Storage") ||
          (get("Priced configuration") &&
            "Priced with " + get("Priced configuration")),
      ],
    ],
    ["Display & graphics", [get("Display"), get("Graphics")]],
    ["Ports & connectivity", [get("Ports"), get("Wireless")]],
    [
      "Software & features",
      [
        get("Operating system"),
        get("Form factor"),
        get("Keyboard"),
        get("Webcam"),
        get("Features"),
      ],
    ],
    ["Configuration", [get("Configuration")]],
  ] as const;

  return (
    <div className="product-information">
      <section
        className="product-detail-panel"
        aria-labelledby="product-specifications"
      >
        <h2 id="product-specifications">Specifications</h2>
        <table
          className="product-spec-table"
          aria-labelledby="product-specifications"
        >
          <tbody>
            {Object.entries(specs).map(([label, value]) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                <td>{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {product.specsNote && (
          <p className="product-detail-note">{product.specsNote}</p>
        )}
      </section>
      <section
        className="product-detail-panel product-about"
        aria-labelledby="product-about"
      >
        <h2 id="product-about">About this item</h2>
        {details?.description && (
          <p className="product-description">{details.description}</p>
        )}
        <ul>
          {about.map(([label, values]) => {
            const content = values.filter(Boolean).join(" · ");
            return content ? (
              <li key={label}>
                <strong>{label}</strong>
                <span>{content}</span>
              </li>
            ) : null;
          })}
        </ul>
        <a
          className="product-contact"
          href={chat(
            "I'd like more information about " +
              (details?.name ?? product.name) +
              " (" +
              product.specs +
              ", item " +
              product.id +
              ").",
          )}
          target="_blank"
          rel="noopener noreferrer"
        >
          <WhatsAppIcon /> Contact for more info <ArrowRight />
        </a>
      </section>
    </div>
  );
}

function ProductPrice({
  product,
}: {
  product: Pick<Product, "price" | "originalPrice" | "priceVariant">;
}) {
  return (
    <b>
      <span className="price-pair">
        {money(product.price)}
        {product.price !== null &&
          product.originalPrice != null &&
          product.originalPrice > product.price && (
            <del title="Reference price">
              <span className="sr-only">Reference price </span>
              {money(product.originalPrice)}
            </del>
          )}
      </span>
      {product.priceVariant && (
        <span className="variant">
          for {product.priceVariant} · Confirm storage
        </span>
      )}
    </b>
  );
}
const initialKinds = new Set(products.map((p) => p.kind));
const money = (v: number | null) =>
  v ? "₹" + v.toLocaleString("en-IN") : "Price on request";
const chat = (text: string) =>
  "https://wa.me/918849993205?text=" +
  encodeURIComponent("Hi Voxen Computers, " + text);
function WhatsAppIcon() {
  return <img className="contact-icon" src="/whatsapp.svg" alt="" />;
}
const categories = [
  ["Laptops", "mac.png"],
  ["Desktops", "pc3.webp"],
  ["Workstations", "photos/d67994940d6b1de.webp"],
  ["Tablets", "ipad.png"],
  ["Custom PCs", "pc2.webp"],
];
const productCondition = (product: Product) =>
  resolveProductCondition(product, galleries);

type Collection = {
  title: string;
  featured: string[];
  includes: (item: Product) => boolean;
};
const collections: Record<string, Collection> = {
  New: {
    title: "New laptops",
    featured: [],
    includes: (p) => p.kind === "Laptops" && productCondition(p) === "New",
  },
  Refurbished: {
    title: "Refurbished laptops",
    featured: ["a8523383a0", "35a18850b2", "01b374898c", "5a890a7205"],
    includes: (p) => isRefurbishedLaptop(p, galleries),
  },
  Gaming: {
    title: "Gaming laptops",
    featured: ["02f9a59b26", "ee9613d5aa", "d2394abccd", "7f75b1bb3f"],
    includes: isGamingLaptop,
  },
  Workstations: {
    title: "Workstations",
    featured: ["fb25dcf6f7", "969d29432e", "95805a1c17", "e2d159e4a5"],
    includes: (p) => p.kind === "Workstations",
  },
  Desktops: {
    title: "Desktops",
    featured: ["6c3cea10df", "d2de892dfe", "eaab1e91bb"],
    includes: (p) => p.kind === "Desktops",
  },
  Budget: {
    title: "Laptops under ₹30,000",
    featured: ["77c42c73e7", "3fbcf8ff03", "b12036d565", "b902ddc70e"],
    includes: (p) =>
      p.kind === "Laptops" && p.price !== null && p.price < 30000,
  },
  Everyday: {
    title: "Everyday laptops",
    featured: ["0c518428cb", "ee7944cd02", "6afd71b971", "8de6523852"],
    includes: (p) =>
      p.kind === "Laptops" &&
      !isGamingLaptop(p) &&
      !isRefurbishedLaptop(p, galleries),
  },
};
const slides = [
  [
    "Custom PCs",
    "Build your own PC",
    "Choose your parts for gaming, creative work or everyday use.",
    "Start building",
    "Builder",
    "custom_pc",
  ],
  [
    "Laptop collection",
    "Find your laptop",
    "Compare processors, memory and storage across our laptop range.",
    "Shop laptops",
    "Laptops",
    "laptops",
  ],
  [
    "Desktop collection",
    "Ready-built PCs",
    "Explore desktop configurations for your home or office.",
    "Shop desktops",
    "Desktops",
    "prebuilt_pc",
  ],
];
function persist<T>(
  key: string,
  initial: T,
): [T, React.Dispatch<React.SetStateAction<T>>] {
  const [value, set] = useState<T>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) || "null") ?? initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {}
  }, [value]);
  return [value, set];
}
const searchHref = (query: string) => pageHref("Search?" + query);

const searchTags = [
  "Laptops under ₹30,000",
  "Desktops under ₹40,000",
  "Gaming laptops",
  "Refurbished laptops",
  "Workstations",
];

const menu = [
  { page: "All products", label: "All products", icon: Menu },
  { page: "Laptops", label: "Laptops" },
  { page: "Desktops", label: "Desktops" },
  { page: "Workstations", label: "Workstations" },
  { page: "Tablets", label: "Tablets" },
  { page: "Builder", label: "Custom PC Builder", icon: Cpu },
  { page: "Support", label: "Support", icon: Headphones },
].filter(
  ({ page }) =>
    initialKinds.has(page) || !categories.some(([name]) => name === page),
);
const parentSection: Record<string, string> = {
  Search: "All products",
  New: "Laptops",
  Refurbished: "Laptops",
  Gaming: "Laptops",
  Budget: "Laptops",
  Everyday: "Laptops",
  Warranty: "Support",
  Returns: "Support",
};

function SearchTags({ query }: { query: string }) {
  return (
    <div
      className="wrap search-tags"
      role="group"
      aria-label="Popular searches"
    >
      <span>Popular searches</span>
      {searchTags.map((tag) => (
        <a
          key={tag}
          href={searchHref(tag)}
          aria-current={
            tag.toLowerCase() === query.toLowerCase() ? "page" : undefined
          }
        >
          {tag}
        </a>
      ))}
    </div>
  );
}

function App() {
  const { data: catalog, connected } = useCatalog();
  const inventory = React.useMemo(
    () => [...(catalog?.products ?? [])].sort((a, b) => b.stock - a.stock),
    [catalog],
  );
  const catalogKinds = new Set(inventory.map((p) => p.kind));
  const find = (id: string) => inventory.find((p) => p.id === id);
  const [build, setBuild] = persist<LineInput[]>("vox-build-quote", []);
  const [page, setPage] = useState(() =>
      routeFromLocation(location, staticCatalog.products),
    ),
    [open, setOpen] = useState(false),
    [q, setQ] = useState(""),
    [slide, setSlide] = useState(0);
  const href = React.useCallback(
    (target: string) => pageHref(target, inventory, catalog?.details),
    [inventory, catalog?.details],
  );
  const go = React.useCallback(
    (path: string) => {
      const nextUrl = href(path);
      if (location.pathname + location.search !== nextUrl || location.hash) {
        history.pushState(null, "", nextUrl);
      }
      setPage(path);
      setOpen(false);
      window.scrollTo(0, 0);
    },
    [href],
  );
  const applyBuild = React.useCallback(
    (items: LineInput[]) => {
      setBuild(items);
      go("Checkout?build");
    },
    [setBuild, go],
  );
  const [savedIds, setSaved] = persist<string[]>("vox-fav", []),
    [compareIds, setCompare] = persist<string[]>("vox-compare", []),
    [cart, setCart] = persist<Record<string, number>>("vox-cart", {}),
    [recent, setRecent] = persist<string[]>("vox-recent", []);
  const saved = savedIds.filter(find);
  const compare = compareIds.filter(find);
  const current = find(page);
  const currentDetails = current && catalog?.details[current.id];
  const similar = current
    ? inventory
        .filter(
          (p) =>
            p.brand === current.brand &&
            p.kind === current.kind &&
            p !== current,
        )
        .slice(0, 4)
    : [];
  const condition = current ? productCondition(current) : "";
  const isPreowned = isPreownedCondition(condition);
  const currentSearch = page.startsWith("Search?") ? page.slice(7) : "";
  const pageName = page.split("?")[0];
  const activeSection = current
    ? menu.some((item) => item.page === current.kind)
      ? current.kind
      : "All products"
    : (parentSection[pageName] ?? pageName);

  function currentLink(section: string) {
    if (section === pageName) return "page" as const;
    if (section === activeSection) return "location" as const;
  }
  useEffect(() => {
    const search = new URLSearchParams(location.search);
    if (
      search.get("account") === "1" ||
      search.has("code") ||
      search.has("error") ||
      search.has("error_code")
    )
      return;
    if (
      location.hash &&
      !location.hash.startsWith("#access_token=") &&
      !location.hash.startsWith("#error=")
    ) {
      const resolved = routeFromLocation(location, inventory);
      history.replaceState(null, "", href(resolved));
    }
  }, [inventory, href]);
  useEffect(() => {
    function navigate() {
      setPage(routeFromLocation(location, inventory));
      setOpen(false);
      window.scrollTo(0, 0);
    }
    function handleInternalClick(event: MouseEvent) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const anchor = (event.target as Element | null)?.closest("a");
      if (
        !anchor ||
        anchor.hasAttribute("download") ||
        (anchor.target && anchor.target !== "_self")
      )
        return;
      const rawHref = anchor.getAttribute("href");
      if (!rawHref || rawHref.startsWith("#")) return;
      const url = new URL(anchor.href, location.href);
      if (url.origin !== location.origin) return;
      if (
        url.pathname.startsWith("/api/") ||
        url.pathname.startsWith("/admin") ||
        /\.(?:html|webp|png|jpe?g|svg|xml|txt|css|js)$/i.test(url.pathname)
      )
        return;
      event.preventDefault();
      if (
        location.pathname + location.search !== url.pathname + url.search ||
        location.hash
      ) {
        history.pushState(null, "", url.pathname + url.search);
      }
      setPage(routeFromLocation(url, inventory));
      setOpen(false);
      window.scrollTo(0, 0);
    }
    window.addEventListener("popstate", navigate);
    window.addEventListener("hashchange", navigate);
    document.addEventListener("click", handleInternalClick);
    return () => {
      window.removeEventListener("popstate", navigate);
      window.removeEventListener("hashchange", navigate);
      document.removeEventListener("click", handleInternalClick);
    };
  }, [inventory]);
  useEffect(() => {
    document.title =
      page === "Home"
        ? "Voxen Computers | Laptops, desktops & custom PCs"
        : (currentDetails?.name || current?.name || page.split("?")[0]) +
          " | Voxen Computers";
    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) {
      const cleanPath = href(page).split("?")[0];
      canonical.setAttribute("href", SITE_ORIGIN + cleanPath);
    }
    if (current)
      setRecent((old) => [page, ...old.filter((x) => x !== page)].slice(0, 4));
  }, [page, current?.id, currentDetails?.name, href]);
  useEffect(() => {
    if (page.startsWith("Search?")) setQ(page.slice(7));
  }, [page]);
  const basket = inventory.filter((p) => cart[p.id] > 0 && p.stock > 0);
  const basketLines = basket.map((p) => ({
    id: p.id,
    qty: Math.min(cart[p.id], p.stock),
  }));
  const isBuildCheckout = page === "Checkout?build";
  const checkoutLines = isBuildCheckout ? build : basketLines;
  const checkoutSubtotal = isBuildCheckout
    ? build.reduce(
        (sum, item) =>
          sum +
          item.qty * (catalog?.parts.find((p) => p.id === item.id)?.price ?? 0),
        0,
      )
    : basket.reduce(
        (sum, p) => sum + (p.price ?? 0) * Math.min(cart[p.id], p.stock),
        0,
      );
  const count = basket.reduce((n, p) => n + Math.min(cart[p.id], p.stock), 0);
  function change(p: Product, n: number) {
    setCart({ ...cart, [p.id]: Math.max(0, Math.min(n, p.stock)) });
  }
  function add(p: Product) {
    change(p, (cart[p.id] || 0) + 1);
    go("Cart");
  }
  function toggle(id: string, list: string[], set: (a: string[]) => void) {
    if (list.includes(id)) set(list.filter((x) => x !== id));
    else if (list === compare && list.length >= 4)
      alert(
        "Remove a product from Compare to add another. You can compare four at a time.",
      );
    else set([...list, id]);
  }
  function actions(p: Product) {
    return (
      <div className="product-actions flex gap-2 items-center">
        <button
          className="primary grow"
          disabled={p.stock === 0}
          onClick={() => add(p)}
        >
          <ShoppingCart />
          {p.stock ? "Add to cart" : "Out of stock"}
        </button>
        <button
          aria-label="Wishlist"
          aria-pressed={saved.includes(p.id)}
          onClick={() => toggle(p.id, saved, setSaved)}
        >
          <Heart fill={saved.includes(p.id) ? "currentColor" : "none"} />
        </button>
        <button
          aria-label="Compare"
          aria-pressed={compare.includes(p.id)}
          onClick={() => toggle(p.id, compare, setCompare)}
        >
          <ArrowLeftRight />
        </button>
      </div>
    );
  }
  function card(p: Product) {
    return (
      <article key={p.id}>
        <a href={href(p.id)}>
          {galleries[p.id] || p.image ? (
            <div className="productPhoto">
              {galleries[p.id]?.illustrative && !p.image && (
                <span className="imageLabel">Illustrative photo</span>
              )}
              <img
                loading="lazy"
                src={p.image || galleries[p.id].photos[0]}
                alt={p.name}
                onLoad={(event) => {
                  event.currentTarget.dataset.loaded = "true";
                }}
                onError={(event) => {
                  event.currentTarget.dataset.loaded = "true";
                }}
              />
            </div>
          ) : null}
          <small>
            {p.brand} · {p.kind}
          </small>
          <h3>{p.name}</h3>
          <p>{p.specs || "Ask for specifications"}</p>
          <span>{p.stock} in stock</span>
          <ProductPrice product={p} />
        </a>
        {actions(p)}
      </article>
    );
  }
  function shelf(key: string) {
    const group = collections[key];
    const picks = group.featured
      .map(find)
      .filter(
        (item): item is Product =>
          !!item && group.includes(item) && item.stock > 0,
      );
    if (catalog && !picks.length) return null;
    return (
      <section className="shelf" aria-label={group.title}>
        <div className="heading">
          <h2>{group.title}</h2>
          <a href={href(key)} aria-label={"View more " + group.title}>
            View more <ArrowRight />
          </a>
        </div>
        {catalog ? (
          <div className={"gridcards" + (picks.length === 3 ? " triple" : "")}>
            {picks.map(card)}
          </div>
        ) : (
          <CatalogSkeleton count={group.featured.length} />
        )}
      </section>
    );
  }
  const [label, title, copy, cta, dest, hero] = slides[slide];
  const summary = basket
    .map(
      (p) =>
        Math.min(cart[p.id], p.stock) +
        " × " +
        p.name +
        " " +
        p.specs +
        (p.priceVariant ? " · confirm " + p.priceVariant : "") +
        (p.price ? " · " + money(p.price) + " each" : "") +
        " (" +
        p.id +
        ")",
    )
    .join("\n");
  return (
    <>
      <header>
        <div className="wrap top flex items-center justify-between">
          <button
            className="mobile"
            aria-label="Menu"
            onClick={() => setOpen(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
          <a href={href("Home")} aria-current={currentLink("Home")}>
            <img className="logo" alt="Voxen Computers" src="/Logo.webp" />
          </a>
          <form
            className="search"
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              go(q.trim() ? "Search?" + q.trim() : "All products");
            }}
          >
            <input
              aria-label="Search products"
              type="search"
              placeholder="Try laptop under ₹30,000"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <button aria-label="Search">
              <Search />
            </button>
          </form>
          <a
            href={href("Compare")}
            aria-label="Compare"
            aria-current={currentLink("Compare")}
          >
            <ArrowLeftRight />
            <span>Compare</span>
            {compare.length || ""}
          </a>
          <a
            href={href("Wishlist")}
            aria-label="Wishlist"
            aria-current={currentLink("Wishlist")}
          >
            <Heart />
            <span>Wishlist</span>
            {saved.length || ""}
          </a>
          <a
            href={href("Account")}
            aria-label="My account"
            aria-current={currentLink("Account")}
          >
            <UserRound />
            <span>Account</span>
          </a>
          <a
            href={href("Cart")}
            aria-label={count ? `Cart, ${count} items` : "Cart"}
            aria-current={currentLink("Cart")}
          >
            <ShoppingCart />
            <span>Cart</span>
            <i>{count}</i>
          </a>
        </div>
        <nav className={open ? "show" : ""}>
          <div className="wrap flex items-center justify-between">
            {menu.map(({ page: section, label, icon: Icon }) => (
              <a
                key={section}
                onClick={() => setOpen(false)}
                href={href(section)}
                aria-current={currentLink(section)}
              >
                {Icon && <Icon aria-hidden="true" />}
                {label}
              </a>
            ))}
          </div>
        </nav>
        {(page === "Home" || page.startsWith("Search?")) && (
          <SearchTags query={currentSearch} />
        )}
      </header>
      {page === "Home" ? (
        <>
          <section
            className={"hero " + hero}
            style={{ backgroundImage: "url(/" + hero + ".webp)" }}
          >
            <div className="wrap relative" key={hero}>
              <div className="intro">
                <small>{label}</small>
                <h1>
                  {title}
                  <em>.</em>
                </h1>
                <p>{copy}</p>
                <a className="primary" href={href(dest)}>
                  {cta}
                  <ArrowRight />
                </a>
              </div>
              <div className="controls">
                {slides.map((s, i) => (
                  <button
                    key={s[0]}
                    aria-label={s[0]}
                    aria-pressed={slide === i}
                    onClick={() => setSlide(i)}
                  />
                ))}
                <button
                  aria-label="Previous"
                  onClick={() => setSlide((slide + 2) % 3)}
                >
                  <ArrowLeft />
                </button>
                <button
                  aria-label="Next"
                  onClick={() => setSlide((slide + 1) % 3)}
                >
                  <ArrowRight />
                </button>
              </div>
            </div>
          </section>
          <main className="wrap">
            <div className="heading">
              <h2>Shop by category</h2>
              <a href={href("All products")}>
                View all <ArrowRight />
              </a>
            </div>
            <div className="tiles">
              {categories
                .filter(
                  ([name]) => name === "Custom PCs" || catalogKinds.has(name),
                )
                .map(([name, img]) => (
                  <a
                    key={name}
                    href={href(name === "Custom PCs" ? "Builder" : name)}
                  >
                    <img src={"/" + img} alt="" />
                    {name}
                    <ChevronRight />
                  </a>
                ))}
            </div>
            {shelf("Refurbished")}
            {shelf("Gaming")}
            <section className="build-feature">
              <div>
                <h2>Build your own PC</h2>
                <p>
                  Pick your processor, graphics card and six more parts. See
                  your total as you build.
                </p>
                <a className="primary" href={href("Builder")}>
                  Build your own <ArrowRight />
                </a>
              </div>
              <img
                src="/pc1.webp"
                loading="lazy"
                alt="Custom desktop PC with illuminated fans"
              />
            </section>
            {shelf("Workstations")}
            {shelf("Desktops")}
            {shelf("Budget")}
            {shelf("Everyday")}
            <h2>Shop laptops by condition</h2>
            <div className="flex flex-wrap gap-3">
              {["New", "Refurbished"].map((kind) => (
                <a key={kind} className="primary" href={href(kind)}>
                  {collections[kind].title} <ArrowRight />
                </a>
              ))}
            </div>
            {recent.length > 0 && (
              <>
                <h2>Recently viewed</h2>
                <div className="gridcards">
                  {recent.map(find).filter(Boolean).map(card)}
                </div>
              </>
            )}
          </main>
        </>
      ) : (
        <main className="wrap inner">
          {current ? (
            <div
              className="product-breadcrumb"
              role="navigation"
              aria-label="Breadcrumb"
            >
              <a href={href("Home")}>Home</a>
              <ChevronRight aria-hidden="true" />
              <a href={href(current.kind)}>{current.kind}</a>
            </div>
          ) : (
            <a href={href("Home")}>
              Home <ChevronRight />
            </a>
          )}
          {current ? (
            <>
              <h1 className="product-title">
                {currentDetails?.name ?? current.name}
              </h1>
              <div className="detail product-overview">
                <div>
                  {current.image || galleries[current.id] ? (
                    <Gallery key={current.id} product={current} />
                  ) : (
                    <a
                      className="primary"
                      href={chat(
                        "please send photos of " +
                          current.name +
                          " " +
                          current.id,
                      )}
                    >
                      Request unit photos
                    </a>
                  )}
                </div>
                <article className="product-buy">
                  <div className="product-availability">
                    <span className="product-stock">
                      {current.stock} in stock
                    </span>
                    {condition && <span>{condition}</span>}
                  </div>
                  <div className="product-price">
                    <ProductPrice product={current} />
                  </div>
                  <dl className="product-highlights">
                    {["Processor", "Memory", "Storage", "Graphics"].map(
                      (label) => {
                        const value = currentDetails?.specs[label];
                        return value ? (
                          <div key={label}>
                            <dt>{label}</dt>
                            <dd>{value}</dd>
                          </div>
                        ) : null;
                      },
                    )}
                  </dl>
                  {!currentDetails && <p>{current.specs}</p>}
                  {actions(current)}
                  {isPreowned && (
                    <p className="product-detail-note">
                      Contact Voxen to confirm unit condition and delivery.
                    </p>
                  )}
                </article>
              </div>
              <ProductInformation product={current} details={currentDetails} />
              {similar.length > 0 && (
                <section
                  className="product-related"
                  aria-labelledby="product-related"
                >
                  <h2 id="product-related">Similar configurations</h2>
                  <div className="gridcards">{similar.map(card)}</div>
                </section>
              )}
            </>
          ) : pageName === "Builder" ? (
            <Builder
              partId={page.split("?part=")[1]}
              onEnquiry={connected ? applyBuild : undefined}
            />
          ) : pageName === "Account" ? (
            <StoreAccount connected={connected} pending={!catalog} />
          ) : !catalog &&
            !["Warranty", "Returns", "Support"].includes(pageName) ? (
            <CatalogSkeleton category={page !== "All products"} count={8} />
          ) : pageName === "Checkout" && connected ? (
            <StoreCheckout
              key={page}
              items={checkoutLines}
              subtotal={checkoutSubtotal}
              channel={isBuildCheckout ? "PC Builder" : "Storefront"}
              onRecorded={() => (isBuildCheckout ? setBuild([]) : setCart({}))}
              onPlaced={() => go("All products")}
            />
          ) : page === "Cart" || page === "Checkout" ? (
            <>
              <h2>{page}</h2>
              {basket.length ? (
                <>
                  {basket.map((p) => (
                    <article className="line" key={p.id}>
                      <a href={href(p.id)}>
                        {p.name}
                        <p>{p.specs}</p>
                        <ProductPrice product={p} />
                      </a>
                      <button
                        aria-label="Decrease"
                        disabled={cart[p.id] <= 1}
                        onClick={() => change(p, cart[p.id] - 1)}
                      >
                        <Minus />
                      </button>
                      {Math.min(cart[p.id], p.stock)}
                      <button
                        aria-label="Increase"
                        disabled={cart[p.id] >= p.stock}
                        onClick={() => change(p, cart[p.id] + 1)}
                      >
                        <Plus />
                      </button>
                      <button aria-label="Remove" onClick={() => change(p, 0)}>
                        <Trash2 />
                      </button>
                    </article>
                  ))}
                  <h3>
                    {count} items ·{" "}
                    {basket.every((x) => x.price)
                      ? money(
                          basket.reduce(
                            (v, p) =>
                              v + p.price * Math.min(cart[p.id], p.stock),
                            0,
                          ),
                        )
                      : "Total by quotation"}
                  </h3>
                  {page === "Cart" ? (
                    <a className="primary" href={href("Checkout")}>
                      Continue to enquiry <ArrowRight />
                    </a>
                  ) : (
                    <Enquiry summary={summary} />
                  )}
                </>
              ) : (
                <Empty />
              )}
            </>
          ) : page === "Warranty" || page === "Returns" ? (
            <LaptopPolicy page={page} />
          ) : page === "Privacy" ? (
            <section className="laptop-policy">
              <h2>Privacy policy</h2>
              <p>
                Voxen Computers uses Supabase to provide customer accounts.
                Account information can include your name and email address,
                including information provided when you sign in with Google.
              </p>
              <p>
                To request account deletion or ask how your information is
                handled, contact Voxen on WhatsApp.
              </p>
              <a className="primary" href={href("Support")}>
                Contact support <ArrowRight />
              </a>
            </section>
          ) : page === "Terms" ? (
            <section className="laptop-policy">
              <h2>Terms &amp; conditions</h2>
              <p>
                Contact Voxen Computers for current product availability,
                delivery and order details.
              </p>
              <p>
                Laptop warranty and replacement details are available in our
                policies.
              </p>
              <p>
                <a href={href("Warranty")}>Laptop warranty</a> ·{" "}
                <a href={href("Returns")}>Returns &amp; replacements</a>
              </p>
              <a className="primary" href={href("Support")}>
                Contact support <ArrowRight />
              </a>
            </section>
          ) : page === "Support" ? (
            <>
              <h2>Contact Voxen Computers</h2>
              <p>
                For stock, shipping, returns or warranty questions, include the
                model and your PIN code.
              </p>
              <a className="primary" href={chat("I need help with a product.")}>
                <WhatsAppIcon /> WhatsApp support
              </a>
              <LeasedLaptopFaq openFirst />
            </>
          ) : page === "Compare" || page === "Wishlist" ? (
            <>
              <h2>{page}</h2>
              {(page === "Compare" ? compare : saved).length ? (
                <div className="gridcards">
                  {(page === "Compare" ? compare : saved)
                    .map(find)
                    .filter(Boolean)
                    .map(card)}
                </div>
              ) : (
                <Empty />
              )}
            </>
          ) : (
            <Listing
              key={page}
              page={page}
              card={card}
              inventory={inventory}
              parts={catalog?.parts ?? []}
            />
          )}
        </main>
      )}
      <StoreFooter />
    </>
  );
}
function StoreFooter() {
  return (
    <footer className="store-footer">
      <div className="wrap">
        <div className="footer-benefits" aria-label="Laptop purchase benefits">
          <div>
            <ClipboardCheck aria-hidden="true" />
            <h2>33+ quality checks</h2>
            <p>Every laptop goes through more than 33 checks before sale.</p>
          </div>
          <a href={pageHref("Returns")}>
            <RotateCcw aria-hidden="true" />
            <h2>15-day replacement</h2>
            <p>
              Report damage or defects on leased laptops within 15 days of
              delivery.
            </p>
            <span>
              Replacement terms <ArrowRight aria-hidden="true" />
            </span>
          </a>
          <a href={pageHref("Warranty")}>
            <ShieldCheck aria-hidden="true" />
            <h2>1-year laptop warranty</h2>
            <p>Every laptop includes a one-year warranty.</p>
            <span>
              Warranty terms <ArrowRight aria-hidden="true" />
            </span>
          </a>
        </div>
        <div className="footer-directory">
          <div className="footer-brand">
            <a href={pageHref("Home")}>
              <img
                className="logo"
                src="/Logo.webp"
                alt="Voxen Computers"
                loading="lazy"
              />
            </a>
            <p>Laptops, desktops, workstations and custom PCs.</p>
          </div>
          <div className="footer-links">
            <h2>Shop</h2>
            <a href={pageHref("Laptops")}>Laptops</a>
            <a href={pageHref("Refurbished")}>Refurbished laptops</a>
            <a href={pageHref("Desktops")}>Desktops</a>
            <a href={pageHref("Workstations")}>Workstations</a>
            <a href={pageHref("Builder")}>Build your own PC</a>
          </div>
          <div className="footer-links">
            <h2>Help & policies</h2>
            <a href={pageHref("Support")}>Support & FAQs</a>
            <a href={pageHref("Warranty")}>Laptop warranty</a>
            <a href={pageHref("Returns")}>Returns & replacements</a>
          </div>
          <div className="footer-links">
            <h2>Connect with Voxen</h2>
            <a href={chat("I have a question.")}>
              <WhatsAppIcon /> WhatsApp
            </a>
            <a href="mailto:voxencomputers@gmail.com">
              <Mail aria-hidden="true" /> Email us
            </a>
            <a href="https://www.instagram.com/voxencomputers">
              <img className="contact-icon" src="/instagram.svg" alt="" />{" "}
              Instagram
            </a>
          </div>
        </div>
        <div className="footer-bottom">
          <span>
            © {new Date().getFullYear()} Voxen Computers · India (INR ₹)
          </span>
          <button type="button" onClick={() => window.scrollTo({ top: 0 })}>
            Back to top <ArrowUp aria-hidden="true" />
          </button>
        </div>
      </div>
    </footer>
  );
}

const leasedLaptopQuestions = [
  {
    question: "What are leased laptops?",
    answer:
      "These are premium business laptops that large IT companies lease for projects. They typically use them for about four to five months. Once the companies retire them from those projects, we bring them to India and make them available to you.",
  },
  {
    question: "What condition are leased laptops in?",
    answer:
      "Many are in near-new condition. We inspect and test each laptop, fix any issues we find, and only put units that pass our quality checks up for sale.",
  },
  {
    question: "Why do leased laptops cost less?",
    answer:
      "These models can be expensive when bought new. Buying one after its corporate lease gives you the same business-grade hardware for a fraction of what it costs new.",
  },
];

function LeasedLaptopFaq({ openFirst = false }: { openFirst?: boolean }) {
  return (
    <section className="laptop-faq" aria-labelledby="leased-laptop-faq">
      <h2 id="leased-laptop-faq">Leased laptop FAQs</h2>
      {leasedLaptopQuestions.map(({ question, answer }, index) => (
        <details key={question} open={openFirst && index === 0}>
          <summary>
            {question}
            <ChevronRight aria-hidden="true" />
          </summary>
          <p>{answer}</p>
        </details>
      ))}
    </section>
  );
}

function LaptopPolicy({ page }: { page: "Warranty" | "Returns" }) {
  return (
    <section className="laptop-policy">
      {page === "Warranty" ? (
        <>
          <h2>Laptop warranty</h2>
          <p>
            All laptops come with a one-year warranty, including leased models.
          </p>
          <h3>Leased laptops</h3>
          <p>
            Your one-year warranty starts on the invoice date. It covers
            hardware and charger failures. Physical damage is excluded.
          </p>
          <p>
            The battery is covered if it lasts less than an hour during normal
            browsing or video playback at moderate brightness.
          </p>
          <h3>New laptops</h3>
          <p>
            For help with a manufacturer warranty claim on a new laptop, contact
            Voxen first.
          </p>
          <h3>Courier charges</h3>
          <p>
            You pay to send the laptop to Voxen. Voxen covers shipping the
            repaired or replacement laptop back to you.
          </p>
        </>
      ) : (
        <>
          <h2>Returns & replacements</h2>
          <h3>Leased laptops</h3>
          <p>
            Report any damage or defect within 15 calendar days of delivery.
            Contact Voxen before sending the laptop. We assess eligibility based
            on when you report the issue.
          </p>
          <p>
            After inspection, we offer a repair or a replacement of the same
            model. If the model is unavailable, we offer another laptop.
          </p>
          <p>
            Approved returns are credited toward another laptop. You pay any
            increase in price. If the other laptop costs less, we can agree on
            accessories to cover the difference. The policy covers damage and
            defects.
          </p>
          <h3>New laptops</h3>
          <p>
            For damage, defects or warranty claims on new laptops, contact Voxen
            for help with the manufacturer’s process.
          </p>
          <h3>Courier charges</h3>
          <p>
            You pay to send the laptop to Voxen. Voxen covers shipping the
            repaired or replacement laptop back to you.
          </p>
        </>
      )}
      <a className="primary" href={pageHref("Support")}>
        Contact support <ArrowRight />
      </a>
    </section>
  );
}

function Empty() {
  return (
    <div>
      <p>No items here yet.</p>
      <a className="primary" href={pageHref("All products")}>
        Browse products
      </a>
    </div>
  );
}
function Listing({
  page,
  card,
  inventory,
  parts,
}: {
  page: string;
  card: (product: Product) => React.ReactNode;
  inventory: Product[];
  parts: Part[];
}) {
  const [category, ...query] = page.split("?");
  const search = category === "Search" ? query.join("?").trim() : "";
  const { matchesText, matchesPrice, budget, terms } = parseSearch(search);
  const collection = [
    "New",
    "Refurbished",
    "Gaming",
    "Budget",
    "Everyday",
  ].includes(category)
    ? collections[category]
    : undefined;
  const baseRows = collection
    ? inventory.filter(collection.includes)
    : inventory;
  const [filters, set] = useState({
    kind:
      categories.some((x) => x[0] === page) ||
      inventory.some((p) => p.kind === page)
        ? page
        : "",
    brand: "",
    ram: "",
    storage: "",
    sort: "",
  });
  const [limit, more] = useState(16);
  const rows = baseRows.filter(
    (p) =>
      (!filters.kind || filters.kind === p.kind) &&
      (!filters.brand || filters.brand === p.brand) &&
      (!filters.storage ||
        p.specs.replace(/\s/g, "").toUpperCase().includes(filters.storage)) &&
      matchesPrice(p.price) &&
      matchesText(
        [
          p.name,
          p.specs,
          p.brand,
          p.kind,
          collections.Refurbished.includes(p) ? "leased refurbished" : "",
          collections.Gaming.includes(p) ? "gaming" : "",
        ].join(" "),
      ) &&
      (!filters.ram ||
        new RegExp("(^|\\D)" + filters.ram + "\\s*(gb|/)", "i").test(p.specs)),
  );
  if (!filters.sort && budget?.target !== undefined) {
    const target = budget.target;
    rows.sort(
      (a, b) => Math.abs(a.price! - target) - Math.abs(b.price! - target),
    );
  } else if (!filters.sort) {
    rows.sort((a, b) => Number(!!galleries[b.id]) - Number(!!galleries[a.id]));
  }
  if (filters.sort === "Name")
    rows.sort((a, b) => a.name.localeCompare(b.name));
  if (filters.sort === "Price ↑")
    rows.sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));
  if (filters.sort === "Price ↓")
    rows.sort((a, b) => (b.price || 0) - (a.price || 0));
  const choices = {
    kind: ["All categories", ...new Set(inventory.map((p) => p.kind))],
    brand: [
      "All brands",
      ...new Set(
        baseRows
          .map((x) => x.brand)
          .filter(Boolean)
          .sort(),
      ),
    ],
    storage: ["Storage", "128GB", "256GB", "512GB", "1TB", "2TB"],
    ram: ["Memory (GB)", "4", "8", "16", "32", "64"],
    sort: [
      budget?.target !== undefined ? "Closest to budget" : "Featured",
      "Most units",
      "Name",
      "Price ↑",
      "Price ↓",
    ],
  };
  const matchingParts =
    search && terms.length
      ? parts.filter(
          (p) =>
            matchesText(p.name + " " + p.category) && matchesPrice(p.price),
        )
      : [];
  return (
    <>
      <h2>
        {search
          ? "Results for “" + search + "”"
          : collection?.title || filters.kind || "All products"}
      </h2>
      {budget && (
        <p className="applied-budget">
          {budget.min && Number.isFinite(budget.max)
            ? money(budget.min) + " to " + money(budget.max)
            : budget.min
              ? "From " + money(budget.min)
              : "Up to " + money(budget.max)}
        </p>
      )}
      <div className="flex gap-3 flex-wrap">
        {Object.entries(choices)
          .filter(([k]) => !collection || k !== "kind")
          .map(([k, list]) => (
            <select
              key={k}
              aria-label={k}
              value={filters[k as keyof typeof filters]}
              onChange={(e) => {
                set({ ...filters, [k]: e.target.value });
                more(16);
              }}
            >
              {list.map((v, i) => (
                <option key={v} value={i ? v : ""}>
                  {v}
                </option>
              ))}
            </select>
          ))}
        <button
          onClick={() =>
            set({ brand: "", kind: "", ram: "", storage: "", sort: "" })
          }
        >
          Clear filters
        </button>
      </div>
      {category === "Refurbished" && <p>Includes leased laptops.</p>}
      <p>{rows.length} configurations</p>
      <div
        className={
          collection || filters.kind ? "gridcards category-grid" : "gridcards"
        }
      >
        {rows.slice(0, limit).map(card)}
      </div>
      {limit < rows.length && (
        <button className="primary" onClick={() => more(limit + 16)}>
          Show more
        </button>
      )}
      {!rows.length && !matchingParts.length && <Empty />}
      {category === "Refurbished" && <LeasedLaptopFaq />}
      {matchingParts.length > 0 && <h3>PC builder components</h3>}
      {matchingParts.map((p) => (
        <a
          className="line"
          key={p.id}
          href={pageHref("Builder?part=" + encodeURIComponent(p.id))}
        >
          {p.name} · <ProductPrice product={p} /> · PC Builder <ArrowRight />
        </a>
      ))}
    </>
  );
}
function Enquiry({ summary }) {
  const [details, set] = useState("");
  return (
    <div>
      <p>
        Include your city, PIN code, quantity and preferred condition. Voxen
        will confirm pricing and delivery.
      </p>
      <textarea
        aria-label="Enquiry details"
        maxLength={600}
        value={details}
        onChange={(e) => set(e.target.value)}
        placeholder="Your requirements"
      />
      <a
        className="primary"
        href={chat(
          "please confirm price and availability.\n" + summary + "\n" + details,
        )}
      >
        <WhatsAppIcon />
        Review in WhatsApp
      </a>
    </div>
  );
}
function Builder({
  partId,
  onEnquiry,
}: {
  partId?: string;
  onEnquiry?: (items: LineInput[]) => void;
}) {
  const host = React.useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const node = host.current;
    let disposed = false;
    setReady(false);
    Promise.all([
      import("./builder.js"),
      commerce<unknown[]>("components")
        .catch(() => hostedCatalog<unknown[]>("components"))
        .catch(() => undefined),
    ]).then(([{ mountBuilder }, components]) => {
      if (disposed || !node) return;
      mountBuilder(node, partId, components, onEnquiry);
      setReady(true);
    });
    return () => {
      disposed = true;
      node?.replaceChildren();
    };
  }, [partId, onEnquiry]);
  return (
    <>
      {!ready && <CatalogSkeleton count={3} />}
      <div ref={host} className="builder-host" />
    </>
  );
}
const fallbackPath = new URLSearchParams(location.search).get("r");
if (fallbackPath && fallbackPath.startsWith("/") && !fallbackPath.startsWith("//")) {
  history.replaceState(null, "", fallbackPath);
}
createRoot(document.getElementById("root")!).render(<App />);
