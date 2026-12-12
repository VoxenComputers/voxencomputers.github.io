import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  isGamingLaptop,
  isRefurbishedLaptop,
  PAGE_TO_PATH,
  pageHref,
  productCondition as resolveProductCondition,
  SITE_ORIGIN,
} from "./storefront-routes.mjs";

const root = dirname(fileURLToPath(import.meta.url));
const dist = resolve(root, "dist");
const today = new Date().toLocaleDateString("en-CA", {
  timeZone: "Asia/Kolkata",
});

const products = JSON.parse(
  readFileSync(resolve(root, "catalog.json"), "utf8"),
);
const details = JSON.parse(
  readFileSync(resolve(root, "product-details.json"), "utf8"),
);
const galleries = JSON.parse(
  readFileSync(resolve(root, "galleries.json"), "utf8"),
);
const parts = JSON.parse(
  readFileSync(resolve(root, "part-index.json"), "utf8"),
);
const baseHtml = readFileSync(resolve(dist, "index.html"), "utf8");

const productCondition = (product) =>
  resolveProductCondition(product, galleries);

const collections = {
  New: {
    title: "New laptops",
    description:
      "Shop brand-new laptops at Voxen Computers with verified specifications and INR pricing across India.",
    filter: (p) => p.kind === "Laptops" && productCondition(p) === "New",
  },
  Refurbished: {
    title: "Refurbished & leased laptops",
    description:
      "Shop 33+ point quality-checked leased and refurbished business laptops with a 1-year warranty and 15-day replacement.",
    filter: (p) => isRefurbishedLaptop(p, galleries),
  },
  Gaming: {
    title: "Gaming laptops",
    description:
      "Compare gaming laptops with dedicated graphics, high-refresh displays, and verified configurations in India.",
    filter: isGamingLaptop,
  },
  Budget: {
    title: "Laptops under ₹30,000",
    description:
      "Affordable tested laptops under ₹30,000 for students, office work, and everyday use at Voxen Computers.",
    filter: (p) => p.kind === "Laptops" && p.price !== null && p.price < 30000,
  },
  Everyday: {
    title: "Everyday laptops",
    description:
      "Reliable laptops for work, study, and daily productivity from Dell, HP, Lenovo, and Apple.",
    filter: (p) =>
      p.kind === "Laptops" &&
      !isGamingLaptop(p) &&
      !isRefurbishedLaptop(p, galleries),
  },
};

const leasedFaqs = [
  {
    q: "What are leased laptops?",
    a: "These are premium business laptops that large IT companies lease for projects. They typically use them for about four to five months. Once the companies retire them from those projects, we bring them to India and make them available to you.",
  },
  {
    q: "What condition are leased laptops in?",
    a: "Many are in near-new condition. We inspect and test each laptop, fix any issues we find, and only put units that pass our quality checks up for sale.",
  },
  {
    q: "Why do leased laptops cost less?",
    a: "These models can be expensive when bought new. Buying one after its corporate lease gives you the same business-grade hardware for a fraction of what it costs new.",
  },
];

const esc = (value) =>
  String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const escJson = (obj) =>
  JSON.stringify(obj).replaceAll("<", "\\u003c").replaceAll(">", "\\u003e");

const formatInr = (price) =>
  price ? "₹" + Number(price).toLocaleString("en-IN") : "Price on request";

const absUrl = (path) => SITE_ORIGIN + path;

function navHtml() {
  const links = [
    ["/", "Home"],
    [PAGE_TO_PATH["All products"], "All products"],
    [PAGE_TO_PATH.Laptops, "Laptops"],
    [PAGE_TO_PATH.Desktops, "Desktops"],
    [PAGE_TO_PATH.Workstations, "Workstations"],
    [PAGE_TO_PATH.Builder, "Custom PC Builder"],
    [PAGE_TO_PATH.Support, "Support"],
  ];
  return (
    "<header><nav aria-label=\"Primary\">" +
    links
      .map(([href, label]) => `<a href="${esc(href)}">${esc(label)}</a>`)
      .join(" · ") +
    "</nav></header>"
  );
}

function footerHtml() {
  return (
    "<footer>" +
    `<a href="${esc(PAGE_TO_PATH.Laptops)}">Laptops</a> · ` +
    `<a href="${esc(PAGE_TO_PATH.Refurbished)}">Refurbished laptops</a> · ` +
    `<a href="${esc(PAGE_TO_PATH.Desktops)}">Desktops</a> · ` +
    `<a href="${esc(PAGE_TO_PATH.Workstations)}">Workstations</a> · ` +
    `<a href="${esc(PAGE_TO_PATH.Builder)}">Build your own PC</a> · ` +
    `<a href="${esc(PAGE_TO_PATH.Support)}">Support &amp; FAQs</a> · ` +
    `<a href="${esc(PAGE_TO_PATH.Warranty)}">Laptop warranty</a> · ` +
    `<a href="${esc(PAGE_TO_PATH.Returns)}">Returns &amp; replacements</a> · ` +
    `<a href="${esc(PAGE_TO_PATH.Privacy)}">Privacy policy</a> · ` +
    `<a href="${esc(PAGE_TO_PATH.Terms)}">Terms &amp; conditions</a>` +
    "</footer>"
  );
}

function productListHtml(items) {
  return (
    "<ul>" +
    items
      .map((p) => {
        const title = details[p.id]?.name || p.name;
        const href = pageHref(p.id, products, details);
        return `<li><a href="${esc(href)}">${esc(title)}</a> — ${esc(p.brand)} · ${esc(p.specs)} · ${esc(formatInr(p.price))}</li>`;
      })
      .join("") +
    "</ul>"
  );
}

function renderHtml({
  path,
  title,
  description,
  ogType = "website",
  ogImage = "/Logo.webp",
  noindex = false,
  schemas = [],
  bodyHtml = "",
}) {
  const canonical = absUrl(path);
  const fullImage = ogImage.startsWith("http") ? ogImage : absUrl(ogImage);
  const extraHead = [
    noindex ? '<meta name="robots" content="noindex, nofollow" />' : "",
    `<meta property="og:type" content="${esc(ogType)}" />`,
    `<meta property="og:site_name" content="Voxen Computers" />`,
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(description)}" />`,
    `<meta property="og:url" content="${esc(canonical)}" />`,
    `<meta property="og:image" content="${esc(fullImage)}" />`,
    ...schemas.map(
      (schema) =>
        `<script type="application/ld+json">${escJson(schema)}</script>`,
    ),
  ]
    .filter(Boolean)
    .join("\n    ");

  let html = baseHtml
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(title)}</title>`)
    .replace(
      /<meta\s+name="description"[^>]*>/,
      `<meta name="description" content="${esc(description)}" />`,
    )
    .replace(
      /<link\s+rel="canonical"[^>]*>/,
      `<link rel="canonical" href="${esc(canonical)}" />`,
    )
    .replace("</head>", `    ${extraHead}\n  </head>`);

  const fallback =
    navHtml() + `<main>${bodyHtml}</main>` + footerHtml();
  html = html.replace('<div id="root"></div>', `<div id="root">${fallback}</div>`);
  return html;
}

function writePage(path, html) {
  const filePath =
    path === "/"
      ? resolve(dist, "index.html")
      : resolve(dist, "." + path, "index.html");
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, html, "utf8");
}

const sitemapEntries = [];

// 1. Homepage
writePage(
  "/",
  renderHtml({
    path: "/",
    title: "Voxen Computers | Laptops, desktops & custom PCs",
    description:
      "Shop laptop and desktop configurations, compare workstations and request a custom PC quote from Voxen Computers in India.",
    ogImage: "/pc1.webp",
    schemas: [
      {
        "@context": "https://schema.org",
        "@type": "ComputerStore",
        name: "Voxen Computers",
        url: SITE_ORIGIN + "/",
        logo: absUrl("/Logo.webp"),
        email: "voxencomputers@gmail.com",
        telephone: "+91-8849993205",
        areaServed: "IN",
        sameAs: ["https://www.instagram.com/voxencomputers"],
      },
      {
        "@context": "https://schema.org",
        "@type": "WebSite",
        name: "Voxen Computers",
        url: SITE_ORIGIN + "/",
        potentialAction: {
          "@type": "SearchAction",
          target: SITE_ORIGIN + "/search/?q={search_term_string}",
          "query-input": "required name=search_term_string",
        },
      },
    ],
    bodyHtml:
      "<h1>Voxen Computers — Laptops, Desktops, Workstations &amp; Custom PCs</h1>" +
      "<p>Shop new and leased laptops, pre-built desktops, professional workstations, and custom PC builds in India.</p>" +
      "<h2>Shop by category</h2>" +
      "<ul>" +
      `<li><a href="${esc(PAGE_TO_PATH.Laptops)}">Laptops</a></li>` +
      `<li><a href="${esc(PAGE_TO_PATH.Refurbished)}">Refurbished &amp; leased laptops</a></li>` +
      `<li><a href="${esc(PAGE_TO_PATH.Gaming)}">Gaming laptops</a></li>` +
      `<li><a href="${esc(PAGE_TO_PATH.Desktops)}">Desktops</a></li>` +
      `<li><a href="${esc(PAGE_TO_PATH.Workstations)}">Workstations</a></li>` +
      `<li><a href="${esc(PAGE_TO_PATH.Builder)}">Custom PC Builder</a></li>` +
      `<li><a href="${esc(PAGE_TO_PATH["All products"])}">All products (${products.length})</a></li>` +
      "</ul>" +
      "<h2>Featured configurations</h2>" +
      productListHtml(products.slice(0, 24)),
  }),
);
sitemapEntries.push({
  loc: absUrl("/"),
  images: [
    "/custom_pc.webp",
    "/laptops.webp",
    "/prebuilt_pc.webp",
    "/pc1.webp",
    "/pc2.webp",
    "/pc3.webp",
    "/Logo.webp",
  ].map(absUrl),
});

// 2. All products
writePage(
  PAGE_TO_PATH["All products"],
  renderHtml({
    path: PAGE_TO_PATH["All products"],
    title: "All products | Voxen Computers",
    description: `Browse ${products.length} laptops, desktops, and workstations with verified specifications and INR pricing at Voxen Computers.`,
    bodyHtml:
      `<h1>All products (${products.length} configurations)</h1>` +
      productListHtml(products),
  }),
);
sitemapEntries.push({ loc: absUrl(PAGE_TO_PATH["All products"]) });

// 3. Kind pages (Laptops, Desktops, Workstations, Tablets if present)
for (const kind of ["Laptops", "Desktops", "Workstations", "Tablets"]) {
  const items = products.filter((p) => p.kind === kind);
  if (!items.length) continue;
  const path = PAGE_TO_PATH[kind];
  writePage(
    path,
    renderHtml({
      path,
      title: `${kind} | Voxen Computers`,
      description: `Shop ${items.length} ${kind.toLowerCase()} at Voxen Computers in India with verified specifications and INR pricing.`,
      schemas: [
        {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: absUrl("/") },
            { "@type": "ListItem", position: 2, name: kind, item: absUrl(path) },
          ],
        },
      ],
      bodyHtml:
        `<h1>${esc(kind)} (${items.length} configurations)</h1>` +
        productListHtml(items),
    }),
  );
  sitemapEntries.push({ loc: absUrl(path) });
}

// 4. Collection pages
for (const [key, col] of Object.entries(collections)) {
  const items = products.filter(col.filter);
  if (!items.length) continue;
  const path = PAGE_TO_PATH[key];
  writePage(
    path,
    renderHtml({
      path,
      title: `${col.title} | Voxen Computers`,
      description: col.description,
      schemas: [
        {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: absUrl("/") },
            { "@type": "ListItem", position: 2, name: "Laptops", item: absUrl(PAGE_TO_PATH.Laptops) },
            { "@type": "ListItem", position: 3, name: col.title, item: absUrl(path) },
          ],
        },
      ],
      bodyHtml:
        `<h1>${esc(col.title)} (${items.length} configurations)</h1>` +
        `<p>${esc(col.description)}</p>` +
        productListHtml(items),
    }),
  );
  sitemapEntries.push({ loc: absUrl(path) });
}

// 5. Custom PC Builder page
const partCategories = [...new Set(parts.map((p) => p.category))];
writePage(
  PAGE_TO_PATH.Builder,
  renderHtml({
    path: PAGE_TO_PATH.Builder,
    title: "Custom PC Builder | Voxen Computers",
    description: `Build your own custom PC from ${parts.length} compatible processors, motherboards, GPUs, memory, storage, and cases at Voxen Computers India.`,
    ogImage: "/custom_pc.webp",
    schemas: [
      {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: absUrl("/") },
          { "@type": "ListItem", position: 2, name: "Custom PC Builder", item: absUrl(PAGE_TO_PATH.Builder) },
        ],
      },
    ],
    bodyHtml:
      "<h1>Custom PC Builder</h1>" +
      `<p>Choose your processor, graphics card, motherboard, memory, storage, power supply, cooler, and case across ${parts.length} components.</p>` +
      "<h2>Component categories</h2>" +
      "<ul>" +
      partCategories.map((c) => `<li>${esc(c)}</li>`).join("") +
      "</ul>",
  }),
);
sitemapEntries.push({ loc: absUrl(PAGE_TO_PATH.Builder) });

// 6. Support, Warranty, Returns, Privacy, Terms
const infoPages = [
  {
    key: "Support",
    title: "Support & FAQs | Voxen Computers",
    description:
      "Contact Voxen Computers for stock, delivery, warranty, returns, and leased laptop FAQs.",
    schemas: [
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: leasedFaqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    bodyHtml:
      "<h1>Contact Voxen Computers</h1>" +
      "<p>For stock, shipping, returns or warranty questions, include the model and your PIN code.</p>" +
      "<h2>Leased laptop FAQs</h2>" +
      leasedFaqs
        .map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`)
        .join(""),
  },
  {
    key: "Warranty",
    title: "Laptop warranty | Voxen Computers",
    description:
      "All laptops from Voxen Computers come with a 1-year warranty covering hardware and charger failures.",
    bodyHtml:
      "<h1>Laptop warranty</h1>" +
      "<p>All laptops come with a one-year warranty, including leased models. Hardware and charger failures are covered from the invoice date.</p>",
  },
  {
    key: "Returns",
    title: "Returns & replacements | Voxen Computers",
    description:
      "15-day replacement policy for leased laptops and manufacturer support for new laptops at Voxen Computers.",
    bodyHtml:
      "<h1>Returns &amp; replacements</h1>" +
      "<p>Report any damage or defect on leased laptops within 15 calendar days of delivery for inspection, repair, or replacement.</p>",
  },
  {
    key: "Privacy",
    title: "Privacy policy | Voxen Computers",
    description:
      "How Voxen Computers handles customer account information and deletion requests.",
    bodyHtml:
      "<h1>Privacy policy</h1>" +
      "<p>Voxen Computers uses Supabase to provide customer accounts. Contact Voxen on WhatsApp to request account deletion or ask how your information is handled.</p>",
  },
  {
    key: "Terms",
    title: "Terms & conditions | Voxen Computers",
    description:
      "Terms and conditions for product availability, warranty, replacement, and orders at Voxen Computers.",
    bodyHtml:
      "<h1>Terms &amp; conditions</h1>" +
      "<p>Contact Voxen Computers for current product availability, delivery, warranty, and replacement terms.</p>",
  },
];

for (const info of infoPages) {
  const path = PAGE_TO_PATH[info.key];
  writePage(
    path,
    renderHtml({
      path,
      title: info.title,
      description: info.description,
      schemas: info.schemas || [],
      bodyHtml: info.bodyHtml,
    }),
  );
  sitemapEntries.push({ loc: absUrl(path) });
}

// 7. Utility non-indexable SPA shells
for (const key of ["Compare", "Wishlist", "Account", "Cart", "Checkout"]) {
  const path = PAGE_TO_PATH[key];
  writePage(
    path,
    renderHtml({
      path,
      title: `${key} | Voxen Computers`,
      description: `${key} on Voxen Computers.`,
      noindex: true,
      bodyHtml: `<h1>${esc(key)}</h1>`,
    }),
  );
}
writePage(
  "/search/",
  renderHtml({
    path: "/search/",
    title: "Search products | Voxen Computers",
    description: "Search laptops, desktops, workstations, and PC builder components.",
    noindex: true,
    bodyHtml: "<h1>Search products</h1>",
  }),
);

// 8. Individual Product Pages
for (const product of products) {
  const detail = details[product.id];
  const displayName = detail?.name || product.name;
  const condition = productCondition(product);
  const path = pageHref(product.id, products, details);
  const canonical = absUrl(path);
  const primaryImage =
    product.image || galleries[product.id]?.photos?.[0] || "/Logo.webp";
  const fullImage = primaryImage.startsWith("http")
    ? primaryImage
    : absUrl(primaryImage);
  const priceText = formatInr(product.price);
  const desc = [
    `${product.brand} ${displayName}`,
    product.specs || "",
    priceText,
    condition || "",
    "Voxen Computers India.",
  ]
    .filter(Boolean)
    .join(" · ");

  const specRows = {
    Brand: product.brand,
    Model: displayName,
    Configuration: product.specs,
    Condition: condition,
    ...(detail?.specs || {}),
  };

  const productSchema = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: displayName,
    sku: product.id,
    brand: { "@type": "Brand", name: product.brand },
    category: product.kind,
    image: [fullImage],
    description: detail?.description || desc,
    offers: {
      "@type": "Offer",
      url: canonical,
      priceCurrency: "INR",
      ...(product.price !== null ? { price: product.price } : {}),
      availability:
        product.stock > 0
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
      itemCondition:
        condition === "New"
          ? "https://schema.org/NewCondition"
          : "https://schema.org/RefurbishedCondition",
    },
  };

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: absUrl("/") },
      ...(PAGE_TO_PATH[product.kind]
        ? [
            {
              "@type": "ListItem",
              position: 2,
              name: product.kind,
              item: absUrl(PAGE_TO_PATH[product.kind]),
            },
          ]
        : []),
      {
        "@type": "ListItem",
        position: PAGE_TO_PATH[product.kind] ? 3 : 2,
        name: displayName,
        item: canonical,
      },
    ],
  };

  const specsTable =
    "<table><tbody>" +
    Object.entries(specRows)
      .filter(([, val]) => val)
      .map(
        ([label, val]) =>
          `<tr><th>${esc(label)}</th><td>${esc(val)}</td></tr>`,
      )
      .join("") +
    "</tbody></table>";

  const related = products
    .filter(
      (p) =>
        p.id !== product.id &&
        p.brand === product.brand &&
        p.kind === product.kind,
    )
    .slice(0, 4);

  writePage(
    path,
    renderHtml({
      path,
      title: `${displayName} | Voxen Computers`,
      description: desc.slice(0, 160),
      ogType: "product",
      ogImage: primaryImage,
      schemas: [productSchema, breadcrumbSchema],
      bodyHtml:
        `<p><a href="/">Home</a> &gt; <a href="${esc(PAGE_TO_PATH[product.kind] || PAGE_TO_PATH["All products"])}">${esc(product.kind)}</a></p>` +
        `<h1>${esc(displayName)}</h1>` +
        `<p><strong>${esc(priceText)}</strong> · ${product.stock} in stock${condition ? ` · ${esc(condition)}` : ""}</p>` +
        (detail?.description ? `<p>${esc(detail.description)}</p>` : "") +
        specsTable +
        (related.length
          ? `<h2>Similar configurations</h2>${productListHtml(related)}`
          : ""),
    }),
  );

  sitemapEntries.push({ loc: canonical });
}

// 9. Write sitemap.xml
const sitemapXml =
  '<?xml version="1.0" encoding="UTF-8"?>\n' +
  "<urlset\n" +
  '  xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"\n' +
  '  xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"\n' +
  ">\n" +
  sitemapEntries
    .map((entry) => {
      const imagesXml = (entry.images || [])
        .map(
          (img) =>
            `    <image:image>\n      <image:loc>${esc(img)}</image:loc>\n    </image:image>`,
        )
        .join("\n");
      return (
        "  <url>\n" +
        `    <loc>${esc(entry.loc)}</loc>\n` +
        `    <lastmod>${today}</lastmod>\n` +
        (imagesXml ? imagesXml + "\n" : "") +
        "  </url>"
      );
    })
    .join("\n") +
  "\n</urlset>\n";

writeFileSync(resolve(dist, "sitemap.xml"), sitemapXml, "utf8");
writeFileSync(resolve(root, "public", "sitemap.xml"), sitemapXml, "utf8");

console.log(
  `Generated ${sitemapEntries.length} indexable SEO pages and sitemap.xml (${products.length} products).`,
);
