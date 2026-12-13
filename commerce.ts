export type LineInput = { id: string; qty: number };
export type QuoteLine = LineInput & {
  name: string;
  specs: string;
  price: number;
  type: string;
};
export type Quote = {
  items: QuoteLine[];
  subtotal: number;
  discount: number;
  total: number;
  code: string;
};
export type PublicOrder = Quote & {
  number: string;
  status: string;
  payment: string;
  tracking: string;
  createdAt: string;
};
export type Account = {
  id: string;
  name: string;
  email: string;
  phone: string;
  city?: string;
  pincode?: string;
  createdAt: string;
  lastLoginAt: string;
};
export type AccountData = {
  account: Account | null;
  orders: PublicOrder[];
  providers?: { google: boolean; phone: boolean };
  notice?: string;
};

export const rupees = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(value);
export const shortDate = (value: string) =>
  value
    ? new Intl.DateTimeFormat("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Kolkata",
      }).format(new Date(value))
    : "—";

export async function commerce<T>(path: string, input?: object): Promise<T> {
  const response = await fetch("/api/" + path, {
    credentials: "same-origin",
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
    ...(input === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        }),
  });
  if (!response.headers.get("Content-Type")?.includes("application/json")) {
    throw new Error("The connected Voxen service is unavailable.");
  }
  const data = await response.json();
  if (!response.ok)
    throw new Error(data.error || "Voxen could not complete the request.");
  return data;
}

export function captureAttribution() {
  const search = new URLSearchParams(location.search);
  let referrer = "";
  try {
    const incoming = new URL(document.referrer);
    if (incoming.origin !== location.origin) referrer = incoming.hostname;
  } catch {}
  const attribution = {
    source: search.get("utm_source") || "",
    medium: search.get("utm_medium") || "",
    campaign: search.get("utm_campaign") || "",
    referrer,
  };
  try {
    const key = "voxen-attribution";
    if (attribution.source || attribution.referrer) {
      sessionStorage.setItem(key, JSON.stringify(attribution));
    } else {
      const saved = sessionStorage.getItem(key);
      if (saved) return JSON.parse(saved) as typeof attribution;
    }
  } catch {}
  return attribution;
}
