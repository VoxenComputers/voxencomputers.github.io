import { randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";

const read = (file) => JSON.parse(readFileSync(file, "utf8"));
export class ShopError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
export const requireThat = (condition, message, status) => {
  if (!condition) throw new ShopError(message, status);
};
export const text = (value, max = 200) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";
export const emailOf = (value) => text(value, 254).toLowerCase();
export const emailValid = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const money = (value) => Math.round(value * 100) / 100;
const date = () => new Date().toISOString();
const statuses = {
  Enquiry: ["Confirmed", "Cancelled"],
  Confirmed: ["Packed", "Cancelled"],
  Packed: ["Shipped", "Cancelled"],
  Shipped: ["Delivered"],
  Delivered: [],
  Cancelled: [],
};
const payments = ["Unpaid", "Paid", "Refunded"];
const shopKinds = [
  "Laptops",
  "Desktops",
  "Workstations",
  "Tablets",
  "Monitors",
  "Networking",
  "Servers & storage",
  "Accessories",
];
const partKinds = [
  "CPU",
  "Motherboard",
  "RAM",
  "GPU",
  "Storage",
  "PSU",
  "Cooling",
  "Case",
];
const conditions = [
  "",
  "New",
  "Leased",
  "Refurbished",
  "Used",
  "Renewed",
  "Confirm with Voxen",
];

function amount(value, label, min, max, integer = false) {
  requireThat(
    typeof value === "number" &&
      Number.isFinite(value) &&
      value >= min &&
      value <= max &&
      (!integer || Number.isInteger(value)),
    "Enter a valid " + label + ".",
  );
  return integer ? value : money(value);
}
function imageUrl(value) {
  const image = text(value, 2000);
  requireThat(
    !image ||
      (/^\/[a-z0-9][a-z0-9/_ .-]*\.(?:avif|gif|jpe?g|png|webp)$/i.test(image) &&
        !image.includes("..")) ||
      /^https:\/\/[^\s"'<>]+$/i.test(image),
    "Use an HTTPS image URL or a local product image path.",
  );
  return image;
}
function specRows(input) {
  const entries = Array.isArray(input) ? input.slice(0, 36) : [];
  const rows = entries
    .map((entry) => {
      requireThat(
        Array.isArray(entry),
        "Add a label and value to each specification.",
      );
      return [text(entry[0], 56), text(entry[1], 300)];
    })
    .filter(([label, value]) => label || value);
  requireThat(
    rows.every(([label, value]) => label && value),
    "Add a label and value to each specification.",
  );
  requireThat(
    new Set(rows.map(([label]) => label.toLowerCase())).size === rows.length,
    "Each specification label must be unique.",
  );
  return rows;
}

export class CommerceStore {
  constructor(root, directory) {
    mkdirSync(directory, { recursive: true });
    this.path = join(directory, "commerce.json");
    this.seed = read(join(root, "catalog.json"));
    this.details = read(join(root, "product-details.json"));
    this.parts = read(join(root, "market.json"));
    this.media = read(join(root, "galleries.json"));
    this.state = existsSync(this.path)
      ? read(this.path)
      : {
          version: 1,
          edits: {},
          coupons: [],
          orders: [],
          accounts: [],
          customerNotes: {},
        };
    requireThat(
      this.state.version === 1,
      "Unsupported local commerce data version.",
    );
  }
  async connect(bridge) {
    this.bridge = bridge;
    this.cloudQueue = Promise.resolve();
    this.catalog = await bridge.start([...this.baseInventory().values()]);
    await this.refresh();
  }
  async refresh() {
    if (!this.bridge) return;
    const { revision, state } = await this.bridge.read();
    if (this.revision == null || revision >= this.revision) {
      this.revision = revision;
      this.state = state;
    }
  }
  change(callback) {
    if (this.bridge) {
      const commit = async () => {
        for (let attempt = 0; attempt < 3; attempt++) {
          const { revision, state } = await this.bridge.read();
          const working = structuredClone(state);
          const result = callback(working);
          const next = await this.bridge.commit(revision, state, working);
          if (next !== null) {
            if (this.revision == null || next >= this.revision) {
              this.revision = next;
              this.state = working;
            }
            return result;
          }
        }
        throw new ShopError(
          "The catalog changed while you were saving. Please try again.",
          409,
        );
      };
      const pending = this.cloudQueue.then(commit);
      this.cloudQueue = pending.catch(() => {});
      return pending;
    }
    const working = structuredClone(this.state);
    const result = callback(working);
    const temp = this.path + "." + randomUUID() + ".tmp";
    try {
      writeFileSync(temp, JSON.stringify(working, null, 2) + "\n", {
        encoding: "utf8",
        mode: 0o600,
        flush: true,
      });
      renameSync(temp, this.path);
    } finally {
      if (existsSync(temp)) unlinkSync(temp);
    }
    this.state = working;
    return result;
  }
  baseInventory() {
    const rows = new Map();
    for (const p of this.seed) {
      const details = this.details[p.id];
      rows.set(p.id, {
        ...p,
        type: "Storefront",
        title: details?.name || p.name,
        description: "",
        fields: Object.entries(details?.specs || {}),
        archived: false,
        image: p.image || "",
        thumbnail: p.image || this.media[p.id]?.photos?.[0] || "",
      });
    }
    for (const p of this.parts) {
      rows.set(p.id, {
        id: p.id,
        type: "PC component",
        name: p.name,
        title: p.name,
        brand: p.name.split(" ")[0],
        kind: p.category,
        specs: "",
        description: "",
        fields: [],
        price: p.price,
        originalPrice: p.originalPrice,
        stock: null,
        condition: "",
        archived: false,
        image: p.image_url || "",
        thumbnail: p.image_url || "",
        compatibility: p.compatibility,
        photos: p.photos,
      });
    }
    return rows;
  }
  inventory(state = this.state) {
    const rows = this.catalog
      ? new Map(this.catalog.map((row) => [row.id, row]))
      : this.baseInventory();
    for (const [id, p] of Object.entries(state.edits)) {
      const original = rows.get(id);
      rows.set(id, {
        ...original,
        ...p,
        thumbnail: p.image || original?.thumbnail || "",
      });
    }
    return rows;
  }
  storefront() {
    const rows = [...this.inventory().values()].filter((p) => !p.archived);
    const products = rows
      .filter((p) => p.type === "Storefront")
      .map(
        ({
          id,
          name,
          brand,
          kind,
          specs,
          stock,
          price,
          condition,
          originalPrice,
          image,
          priceVariant,
          specsNote,
        }) => ({
          id,
          name,
          brand,
          kind,
          specs,
          stock,
          price,
          condition,
          originalPrice,
          image,
          priceVariant,
          specsNote,
        }),
      );
    const details = Object.fromEntries(
      rows
        .filter((p) => p.type === "Storefront")
        .map((p) => [
          p.id,
          {
            name: p.title || p.name,
            description: p.description,
            specs: Object.fromEntries(p.fields),
          },
        ]),
    );
    const parts = rows
      .filter((p) => p.type === "PC component" && p.stock !== 0)
      .map((p) => ({
        id: p.id,
        name: p.name,
        category: p.kind,
        price: p.price,
        originalPrice: p.originalPrice,
      }));
    return { products, details, parts };
  }
  components() {
    return [...this.inventory().values()]
      .filter((p) => p.type === "PC component" && !p.archived && p.stock !== 0)
      .map((p) => ({
        id: p.id,
        category: p.kind,
        name: p.name,
        price: p.price,
        originalPrice: p.originalPrice,
        image_url: p.image || p.thumbnail || "/pc2.webp",
        photos: p.photos || [],
        compatibility: p.compatibility || {},
        description: p.description,
        specs: p.specs,
      }));
  }
  saveProduct(input) {
    const current = this.inventory().get(input.id);
    requireThat(!input.id || current, "Product not found.", 404);
    const type = current?.type || text(input.type) || "Storefront";
    requireThat(
      type === "Storefront" || type === "PC component",
      "Choose a product type.",
    );
    const kind = text(input.kind, 60);
    const name = text(input.name, 400);
    const brand = text(input.brand, 80);
    const specs = text(input.specs, 800);
    const fields = specRows(input.fields);
    const condition = text(input.condition, 60);
    requireThat(
      (type === "Storefront" ? shopKinds : partKinds).includes(kind),
      "Choose a category.",
    );
    requireThat(name && brand, "Enter the product name and brand.");
    requireThat(
      type === "PC component" || specs || fields.length,
      "Add at least one product specification.",
    );
    requireThat(conditions.includes(condition), "Choose a product condition.");
    const price = amount(input.price, "selling price", 1, 100000000);
    const originalPrice =
      input.originalPrice == null
        ? null
        : amount(input.originalPrice, "reference price", price, 100000000);
    const stock =
      input.stock == null && type === "PC component"
        ? null
        : amount(input.stock, "stock count", 0, 1000000, true);
    const id = current?.id || randomUUID().replaceAll("-", "").slice(0, 14);
    const product = {
      id,
      type,
      name,
      title: text(input.title, 180) || name,
      brand,
      kind,
      condition,
      specs,
      fields,
      description: text(input.description, 4000),
      image: imageUrl(input.image),
      price,
      originalPrice,
      stock,
      archived: input.archived === true,
      priceVariant: text(input.priceVariant, 120),
      updatedAt: date(),
    };
    return this.change((state) => {
      state.edits[id] = product;
      return product;
    });
  }
  setArchived(id, archived) {
    const product = this.inventory().get(id);
    requireThat(product, "Product not found.", 404);
    return this.change((state) => {
      state.edits[id] = { ...state.edits[id], archived, updatedAt: date() };
    });
  }
  saveCoupon(input) {
    const code = text(input.code, 33).toUpperCase();
    requireThat(
      /^[A-Z0-9][A-Z0-9_-]{1,31}$/.test(code),
      "Use 2 to 32 letters, numbers, hyphens or underscores for the code.",
    );
    const type = text(input.type);
    requireThat(["Percent", "Fixed"].includes(type), "Choose a discount type.");
    const ends = text(input.ends, 10);
    const starts = text(input.starts, 10);
    requireThat(
      [starts, ends].every(
        (value) =>
          !value ||
          (/^\d{4}-\d{2}-\d{2}$/.test(value) &&
            Number.isFinite(Date.parse(value))),
      ),
      "Enter valid coupon dates.",
    );
    requireThat(
      !ends || !starts || ends >= starts,
      "The end date must follow the start date.",
    );
    const coupon = {
      id: text(input.id) || randomUUID(),
      code,
      type,
      value: amount(
        input.value,
        "discount amount",
        0.01,
        type === "Percent" ? 100 : 10000000,
      ),
      min: amount(input.min ?? 0, "minimum subtotal", 0, 100000000),
      limit:
        input.limit == null
          ? null
          : amount(input.limit, "redemption limit", 1, 1000000, true),
      active: input.active === true,
      starts,
      ends,
    };
    return this.change((state) => {
      const existing = state.coupons.findIndex((row) => row.id === coupon.id);
      requireThat(!input.id || existing !== -1, "Coupon not found.", 404);
      requireThat(
        !state.coupons.some((row) => row.code === code && row.id !== coupon.id),
        "This coupon code already exists.",
        409,
      );
      if (existing === -1) state.coupons.unshift(coupon);
      else state.coupons[existing] = coupon;
      return coupon;
    });
  }
  quote(input, state = this.state) {
    requireThat(
      Array.isArray(input.items) &&
        input.items.length > 0 &&
        input.items.length <= 50,
      "Add at least one item to your cart.",
    );
    const inventory = this.inventory(state);
    const seen = new Set();
    const items = input.items.map((row) => {
      requireThat(
        row && typeof row === "object",
        "Check the items in your cart.",
      );
      const product = inventory.get(text(row.id, 120));
      const qty = amount(row.qty, "quantity", 1, 999, true);
      requireThat(
        product && !product.archived && product.price > 0,
        "An item in your cart is unavailable.",
        409,
      );
      requireThat(!seen.has(product.id), "An item was submitted twice.");
      seen.add(product.id);
      requireThat(
        product.stock == null || qty <= product.stock,
        "Only " + (product.stock ?? 0) + " in stock for " + product.name + ".",
        409,
      );
      return {
        id: product.id,
        name: product.name,
        specs: product.specs,
        qty,
        price: product.price,
        type: product.type,
      };
    });
    const subtotal = money(items.reduce((sum, p) => sum + p.qty * p.price, 0));
    let discount = 0;
    const code = text(input.code, 32).toUpperCase();
    let couponId = null;
    if (code) {
      const coupon = state.coupons.find(
        (row) => row.code === code && row.active,
      );
      const today = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date());
      requireThat(
        coupon &&
          (!coupon.starts || coupon.starts <= today) &&
          (!coupon.ends || coupon.ends >= today),
        "This discount code is unavailable.",
      );
      requireThat(
        subtotal >= coupon.min,
        "The cart does not meet the discount minimum.",
      );
      requireThat(
        coupon.limit == null ||
          state.orders.filter(
            (order) =>
              order.couponId === coupon.id && order.status !== "Cancelled",
          ).length < coupon.limit,
        "This discount code has reached its limit.",
      );
      discount = money(
        Math.min(
          subtotal,
          coupon.type === "Percent"
            ? (subtotal * coupon.value) / 100
            : coupon.value,
        ),
      );
      couponId = coupon.id;
    }
    return {
      items,
      subtotal,
      discount,
      total: money(subtotal - discount),
      code,
      couponId,
    };
  }
  createOrder(input, account, source) {
    const customer = {
      name: text(input.name, 100),
      email: account?.email || emailOf(input.email),
      phone: text(input.phone, 32),
      city: text(input.city, 100),
      pin: text(input.pin, 12),
      address: text(input.address, 360),
    };
    requireThat(
      customer.name && emailValid(customer.email),
      "Enter your name and a valid email address.",
    );
    requireThat(
      /^[+ ()\d-]{8,32}$/.test(customer.phone) &&
        customer.phone.replace(/\D/g, "").length >= 8,
      "Enter a valid phone number.",
    );
    requireThat(
      customer.city && /^\d{6}$/.test(customer.pin),
      "Enter your city and six-digit PIN code.",
    );
    const requestId = text(input.requestId, 36);
    requireThat(
      /^[0-9a-f-]{36}$/i.test(requestId),
      "Refresh the page and try the enquiry again.",
    );
    return this.change((state) => {
      const existing = state.orders.find(
        (row) =>
          row.requestId === requestId &&
          row.accountId === (account?.id || null) &&
          row.customer.email === customer.email,
      );
      if (existing) return existing;
      const quote = this.quote(input, state);
      const now = date();
      const order = {
        id: randomUUID(),
        number: "VX-" + String(1001 + state.orders.length),
        requestId,
        ...quote,
        customer,
        accountId: account?.id || null,
        source,
        status: "Enquiry",
        payment: "Unpaid",
        notes: text(input.notes, 1000),
        adminNote: "",
        tracking: "",
        createdAt: now,
        updatedAt: now,
        history: [{ status: "Enquiry", at: now }],
      };
      state.orders.unshift(order);
      return order;
    });
  }
  updateOrder(id, input) {
    return this.change((state) => {
      const order = state.orders.find((row) => row.id === id);
      requireThat(order, "Order not found.", 404);
      const next = text(input.status);
      requireThat(
        next === order.status || statuses[order.status]?.includes(next),
        "This order cannot move to that status.",
        409,
      );
      requireThat(payments.includes(input.payment), "Choose a payment status.");
      if (next !== order.status) {
        const delta =
          next === "Confirmed"
            ? -1
            : next === "Cancelled" && order.status !== "Enquiry"
              ? 1
              : 0;
        if (delta) {
          const inventory = this.inventory(state);
          for (const item of order.items) {
            const product = inventory.get(item.id);
            if (delta < 0)
              requireThat(
                product &&
                  !product.archived &&
                  (product.stock == null || product.stock >= item.qty),
                "Insufficient stock for " + item.name + ".",
                409,
              );
            if (product?.stock != null)
              state.edits[item.id] = {
                ...state.edits[item.id],
                stock: product.stock + delta * item.qty,
                updatedAt: date(),
              };
          }
        }
        order.history.push({ status: next, at: date() });
      }
      Object.assign(order, {
        status: next,
        payment: input.payment,
        adminNote: text(input.adminNote, 2000),
        tracking: text(input.tracking, 140),
        updatedAt: date(),
      });
      return order;
    });
  }
  adminData() {
    const { accounts, orders, coupons, customerNotes } = this.state;
    return {
      products: [...this.inventory().values()],
      accounts: accounts.map(publicAccount),
      orders,
      coupons,
      customerNotes,
      statuses,
      shopKinds,
      partKinds,
    };
  }
}

export function publicAccount(account) {
  const { id, name, email, phone, city = "", pincode = "", createdAt, lastLoginAt } = account;
  return { id, name, email, phone, city, pincode, createdAt, lastLoginAt };
}
export function publicOrder(order) {
  const {
    number,
    items,
    subtotal,
    discount,
    total,
    code,
    status,
    tracking,
    payment,
    createdAt,
  } = order;
  return {
    number,
    items,
    subtotal,
    discount,
    total,
    code,
    status,
    tracking,
    payment,
    createdAt,
  };
}
