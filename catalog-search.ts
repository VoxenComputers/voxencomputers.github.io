type Budget = { min: number; max: number; target?: number };

const amount = String.raw`(?:₹\s*|(?:rs\.?|inr)\s*)?\d[\d,]*(?:\.\d+)?(?:\s*(?:k|lakhs?|lacs?|l))?(?![\w.,])`;
const rangePattern = new RegExp(
  String.raw`(?<![\w.,])(?:between\s+)?(${amount})\s*(?:[–—-]|\bto\b|\band\b)\s*(${amount})`,
  "i",
);
const budgetPattern = new RegExp(
  String.raw`\b(under|below|up\s+to|less\s+than|max(?:imum)?|over|above|more\s+than|at\s+least|around|about|budget(?:\s+of)?)\s*(${amount})`,
  "i",
);
const explicitAmount = new RegExp(
  String.raw`(?:₹\s*|\b(?:rs\.?|inr)\s*)\d[\d,]*(?:\.\d+)?(?:\s*(?:k|lakhs?|lacs?|l))?(?![\w.,])|\b(?:\d{2,}(?:\.\d+)?\s*k|\d+(?:\.\d+)?\s*(?:lakhs?|lacs?)|\d{1,3}(?:,\d{2})*,\d{3})(?!\w)`,
  "i",
);

function parseAmount(value: string) {
  const number = Number(
    value.match(/\d[\d,]*(?:\.\d+)?/)?.[0].replaceAll(",", ""),
  );
  if (/k$/i.test(value)) return number * 1000;
  if (/l(?:akhs?|acs?)?$/i.test(value)) return number * 100000;
  return number;
}

export function searchWords(value: string) {
  return (
    value
      .toLowerCase()
      .replace(/\b(?:notebooks?|laptops?)\b/g, "laptop")
      .replace(/\b(?:desktops?(?:\s+pcs?)?|pcs?)\b/g, "desktop")
      .replace(/\b(workstations?|tablets?|monitors?|cameras?)\b/g, (word) =>
        word.endsWith("s") ? word.slice(0, -1) : word,
      )
      .replace(/\b(?:ex[ -]?leased?|pre[ -]?leased?|leased)\b/g, "leased")
      .replace(/(\d)\s+(gb|tb)\b/g, "$1$2")
      .replace(/\b(core\s+)?([ir])\s*-\s*([3579])/g, "$2$3")
      .match(/[a-z0-9]+/g) ?? []
  );
}

export function parseSearch(query: string) {
  const range = query.match(rangePattern);
  const qualified = query.match(budgetPattern);
  const explicit = query.match(explicitAmount);
  let match: string | undefined;
  let budget: Budget | undefined;

  if (range) {
    // In "25–30k", the unit at the end applies to both amounts.
    const unit = range[2].match(/(?:k|lakhs?|lacs?|l)$/i)?.[0] ?? "";
    const first = parseAmount(
      /^\d+(?:\.\d+)?$/.test(range[1]) ? range[1] + unit : range[1],
    );
    const second = parseAmount(range[2]);
    if (Math.min(first, second) >= 100) {
      match = range[0];
      budget = { min: Math.min(first, second), max: Math.max(first, second) };
    }
  }

  if (!budget && (qualified || explicit)) {
    const operator = qualified?.[1].toLowerCase() ?? "around";
    const target = parseAmount(qualified?.[2] ?? explicit![0]);
    if (target >= 100) {
      match = qualified?.[0] ?? explicit![0];
      if (/^(over|above|more|at least)/.test(operator)) {
        budget = { min: target, max: Infinity, target };
      } else if (/^(around|about)$/.test(operator)) {
        budget = { min: target * 0.9, max: target * 1.1, target };
      } else {
        budget = { min: 0, max: target, target };
      }
    }
  }

  const text = match ? query.replace(match, " ") : query;
  const terms = searchWords(text).filter(
    (word) =>
      !/^(a|an|the|with|for|in|show|me|find|buy|priced|price)$/.test(word),
  );

  return {
    terms,
    budget,
    matchesText: (value: string) => {
      const words = searchWords(value);
      return terms.every((term) =>
        words.some((word) =>
          term.length < 3 || /\d/.test(term)
            ? word === term ||
              (/^[a-z]+\d+$/.test(term) && word.startsWith(term))
            : word.includes(term),
        ),
      );
    },
    matchesPrice: (price: number | null) =>
      !budget || (price !== null && price >= budget.min && price <= budget.max),
  };
}
