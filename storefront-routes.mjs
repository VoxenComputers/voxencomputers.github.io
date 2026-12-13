export const SITE_ORIGIN = "https://voxencomputers.store";

export const LEASED_IDS = new Set([
  "a8523383a0",
  "b12036d565",
  "35a18850b2",
  "8f654bf655",
  "01b374898c",
  "118fd2b121",
  "83b859c7ad",
  "b902ddc70e",
  "88e55efd1e",
  "5a890a7205",
  "2464290c41",
  "dfe4643cdb",
  "50ca1d3718",
  "d0ce1f0379",
  "3980ec8b55",
]);

export function productCondition(product, galleries = {}) {
  const condition =
    product.condition === "Confirm with Voxen"
      ? galleries[product.id]?.condition ||
        (LEASED_IDS.has(product.id) ? "Leased" : "")
      : product.condition;
  return condition === "Ex-lease" ? "Leased" : condition;
}

export function isPreownedCondition(condition) {
  return /^(?:refurbished|leased|used|renewed)$/i.test(condition || "");
}

export const isGamingLaptop = (product) =>
  product.kind === "Laptops" &&
  /gaming|alienware|victus|geforce|legion|predator/i.test(product.name);

export const isRefurbishedLaptop = (product, galleries = {}) =>
  product.kind === "Laptops" &&
  isPreownedCondition(productCondition(product, galleries));

export const PAGE_TO_PATH = {
  Home: "/",
  "All products": "/all-products/",
  Laptops: "/laptops/",
  Desktops: "/desktops/",
  Workstations: "/workstations/",
  Tablets: "/tablets/",
  New: "/new-laptops/",
  Refurbished: "/refurbished-laptops/",
  Gaming: "/gaming-laptops/",
  Budget: "/laptops-under-30000/",
  Everyday: "/everyday-laptops/",
  Builder: "/builder/",
  Support: "/support/",
  Warranty: "/warranty/",
  Returns: "/returns/",
  Privacy: "/privacy/",
  Terms: "/terms/",
  Compare: "/compare/",
  Wishlist: "/wishlist/",
  Account: "/account/",
  Cart: "/cart/",
  Checkout: "/checkout/",
};

const PATH_TO_PAGE = Object.fromEntries(
  Object.entries(PAGE_TO_PATH).map(([page, path]) => [
    path === "/" ? "/" : path.replace(/\/$/, ""),
    page,
  ]),
);

export function slugify(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function productPath(id, name) {
  const slug = slugify(name);
  return "/product/" + (slug ? slug + "-" + id : id) + "/";
}

export function parseProductId(pathname, products = []) {
  const match = pathname.match(/^\/product\/([^/]+)\/?$/i);
  if (!match) return "";
  const segment = decodeURIComponent(match[1]);
  const direct = products.find((p) => p.id === segment);
  if (direct) return direct.id;
  const suffix = products.find((p) => segment.endsWith("-" + p.id));
  if (suffix) return suffix.id;
  const parts = segment.split("-");
  return parts[parts.length - 1] || segment;
}

export function pageHref(page, products = [], details = {}) {
  if (!page || page === "Home") return "/";
  if (page === "Leased") return PAGE_TO_PATH.Refurbished;
  if (page === "Bulk orders") return PAGE_TO_PATH["All products"];
  if (page in PAGE_TO_PATH) return PAGE_TO_PATH[page];
  if (page.startsWith("Builder?part=")) {
    return "/builder/?part=" + encodeURIComponent(page.slice("Builder?part=".length));
  }
  if (page.startsWith("Search?")) {
    return "/search/?q=" + encodeURIComponent(page.slice("Search?".length));
  }
  if (page === "Checkout?build") return "/checkout/?build=1";
  if (page === "Account?signin=error") return "/account/?signin=error";
  const product = products.find((p) => p.id === page);
  const name = details[page]?.name || product?.name || "";
  return productPath(page, name);
}

export function normalizeLegacyHash(rawHash) {
  const value = decodeURIComponent((rawHash || "").replace(/^#/, ""));
  if (!value) return "";
  if (value === "Leased") return "Refurbished";
  if (value === "Bulk orders") return "All products";
  if (
    value.startsWith("access_token=") ||
    value.startsWith("error=") ||
    value.includes("signin=error")
  ) {
    return "Account";
  }
  return value;
}

export function routeFromLocation(loc, products = []) {
  try {
    const search = new URLSearchParams(loc.search || "");
    if (
      search.get("account") === "1" ||
      search.has("code") ||
      search.has("error") ||
      search.has("error_code")
    ) {
      return "Account";
    }

    const rawPath = (loc.pathname || "/").replace(/\/+$/, "") || "/";
    if (rawPath !== "/" && rawPath !== "/index.html") {
      if (rawPath === "/builder") {
        const part = search.get("part");
        return part ? "Builder?part=" + part : "Builder";
      }
      if (rawPath === "/search") {
        const q = search.get("q");
        return q ? "Search?" + q : "All products";
      }
      if (rawPath === "/checkout") {
        return search.get("build") === "1" ? "Checkout?build" : "Checkout";
      }
      if (rawPath === "/account") {
        return search.has("signin") ? "Account?signin=error" : "Account";
      }
      if (rawPath.startsWith("/product/")) {
        return parseProductId(loc.pathname, products) || "All products";
      }
      if (rawPath in PATH_TO_PAGE) return PATH_TO_PAGE[rawPath];
    }

    const fromHash = normalizeLegacyHash(loc.hash);
    return fromHash || "Home";
  } catch {
    return "Home";
  }
}
