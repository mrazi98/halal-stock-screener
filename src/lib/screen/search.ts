type Searchable = {
  symbol: string;
  name: string;
  tvSymbol?: string;
};

const SKIPPED_NAME_WORDS = new Set([
  "the",
  "and",
  "inc",
  "incorporated",
  "ltd",
  "limited",
  "corp",
  "corporation",
  "plc",
  "company",
  "co",
]);

function compact(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function bareTicker(symbol: string): string {
  return symbol.toLowerCase().replace(/\.ns$/, "");
}

function tradingViewTicker(stock: Searchable): string {
  const tv = stock.tvSymbol?.toLowerCase() ?? "";
  const afterExchange = tv.includes(":") ? tv.slice(tv.indexOf(":") + 1) : tv;
  return compact(afterExchange);
}

function nameWords(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((word) => word && !SKIPPED_NAME_WORDS.has(word));
}

function withinOneEdit(left: string, right: string): boolean {
  if (left === right || Math.abs(left.length - right.length) > 1) return false;
  if (left.length < 5 || right.length < 5) return false;
  let edits = 0;
  let i = 0;
  let j = 0;
  while (i < left.length && j < right.length) {
    if (left[i] === right[j]) {
      i += 1;
      j += 1;
      continue;
    }
    edits += 1;
    if (edits > 1) return false;
    if (left.length > right.length) i += 1;
    else if (right.length > left.length) j += 1;
    else {
      i += 1;
      j += 1;
    }
  }
  if (i < left.length || j < right.length) edits += 1;
  return edits === 1;
}

/** Lower is a closer match. Null means the query does not match. */
export function searchRank(stock: Searchable, query: string): number | null {
  const needle = query.trim().toLowerCase();
  if (!needle) return 0;
  const folded = compact(needle);
  const bare = bareTicker(stock.symbol);
  const tv = stock.tvSymbol?.toLowerCase() ?? "";
  const tvTicker = tradingViewTicker(stock);

  if (
    stock.symbol.toLowerCase() === needle ||
    bare === folded ||
    tv === needle ||
    tvTicker === folded
  ) {
    return 0;
  }

  if (folded.length >= 2 && (bare.startsWith(folded) || tvTicker.startsWith(folded))) {
    return 1;
  }

  const name = stock.name.toLowerCase();
  if (needle.length >= 4 && name.includes(needle)) return 2;

  const words = nameWords(stock.name);
  const joined = words.join("");
  if (
    words.some((word) => withinOneEdit(folded, word)) ||
    withinOneEdit(folded, joined)
  ) {
    return 3;
  }

  return null;
}

export function matchesListQuery(stock: Searchable, query: string): boolean {
  return searchRank(stock, query) !== null;
}
