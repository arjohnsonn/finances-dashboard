import type { Category } from "@/lib/types"

export type Brand = { pattern: RegExp; name: string; category: Category }
export type PersonalRules = { brands?: Brand[]; keywords?: Array<[RegExp, Category]>; keepUpper?: string[] }

const personalRules: PersonalRules =
  Object.values(import.meta.glob<PersonalRules>("./personal-rules.ts", { eager: true, import: "default" }))[0] ?? {}

const ACH_MARKER = /\b(PPD|CCD|WEB|TEL|CTX|ARC) ID:/
const PROCESSOR_PREFIX = /^(SQ|TST|PY|DD|PP|IC|SPO|BT|PAYPAL|GOOGLE)\s?\*\s?/i
const SHOPIFY_PREFIX = /^SP\s+(?=\S)/
const KEEP_UPPER = new Set([
  ...["LLC", "USA", "IRS", "AMC", "ATM", "BBQ", "CVS", "HEB", "UPS", "USPS", "AI", "II", "III", "IV", "XII", "TX", "SF", "LA", "NY", "QT", "WM"],
  ...(personalRules.keepUpper ?? []),
])
const TITLE_SMALL = new Set(["THE", "OF", "AND", "INC", "INC.", "CO", "CO."])

export const collapse = (text: string) => text.replace(/\s+/g, " ").trim()

const isCodeToken = (token: string) =>
  token.startsWith("#") || /^\d+$/.test(token) || /^[A-Z]{0,2}-?\d{3,}[\w-]*$/i.test(token) || /\d{3}-\d{3,}/.test(token)

const isAddressToken = (token: string) => /(https?:|www\.|\.(com|net|org|io|co|me|info|ai|online)\b|\/)/i.test(token)

const isBoundaryToken = (token: string) => /^[-–]$/.test(token) || /^(inc\.?|llc|corp\.?|co\.)$/i.test(token)

function cardMerchant(raw: string) {
  const fields = raw.trim().split(/\s{2,}/)
  const isPending = /^POS DEBIT$/i.test(fields[0]) && fields.length > 1
  let text = isPending ? fields[1] : collapse(raw).replace(/\s\d{2}\/\d{2}$/, "").replace(/\s[A-Z]{2}$/, "")
  text = text.replace(PROCESSOR_PREFIX, "").replace(SHOPIFY_PREFIX, "")
  const beforeStar = text.split("*")[0].trim()
  if (beforeStar.length >= 2) text = beforeStar

  const kept: string[] = []
  for (const token of text.split(" ")) {
    if (!kept.length) {
      if (!isCodeToken(token)) kept.push(token)
      continue
    }
    if (isCodeToken(token) || isAddressToken(token) || isBoundaryToken(token)) break
    kept.push(token)
  }
  return (kept.join(" ") || text).replace(/[\s\-–,:&]+$/, "")
}

function zelleMerchant(direction: string, who: string) {
  const words = who.split(" ")
  if (words.length > 1 && /\d/.test(words[words.length - 1])) words.pop()
  const name = words.join(" ")
  const proper = name === name.toLowerCase() ? name.replace(/\b[a-z]/g, (letter) => letter.toUpperCase()) : titleCase(name)
  return /[a-z]/i.test(name) ? `Zelle ${direction} ${proper}` : `Zelle ${direction}`
}

export function extractMerchant(raw: string, type: string): { rawMerchant: string; isCard: boolean } {
  const text = collapse(raw)
  const named = (rawMerchant: string) => ({ rawMerchant, isCard: false })
  let match: RegExpExecArray | null

  if ((match = /^Zelle payment (to|from) (.+)$/i.exec(text))) return named(zelleMerchant(match[1].toLowerCase(), match[2]))
  if (/^VENMO\b/i.test(text)) return named("Venmo")
  if ((match = /^Online Transfer (to|from) \S+ \.\.\.(\d{4})/i.exec(text)))
    return named(`Transfer ${match[1].toLowerCase()} account ending ${match[2]}`)
  if ((match = /^Payment to Chase card ending in (\d{4})/i.exec(text))) return named(`Chase card ending ${match[1]}`)
  if ((match = /^Online (?:RealTime )?payment to (.+?) transaction#/i.exec(text))) return named(match[1])
  if (/^ATM CASH DEPOSIT/i.test(text)) return named("ATM deposit")
  if (/^ATM WITHDRAWAL/i.test(text)) return named("ATM withdrawal")
  if (/^Reversal:/i.test(text)) return named("Card reversal")
  if (/^REMOTE ONLINE DEPOSIT/i.test(text)) return named("Mobile check deposit")
  if (/^DEPOSIT\b/i.test(text)) return named("Deposit")
  if (/FOREIGN EXCHANGE RATE ADJUSTMENT FEE/i.test(text)) return named("Foreign exchange fee")
  if (ACH_MARKER.test(text)) return named(raw.trimStart().slice(0, 16).trim() || text)
  if (type === "FEE_TRANSACTION") return named("Bank fee")
  return { rawMerchant: cardMerchant(raw), isCard: true }
}

function titleWord(word: string) {
  if (/[a-z]/.test(word) || /&/.test(word) || /^[A-Z](-[A-Z])+$/.test(word)) return word
  if (KEEP_UPPER.has(word.replace(/[.,]/g, ""))) return word
  if (!/[AEIOUY]/.test(word) && word.length <= 3) return word
  return word
    .split("-")
    .map((part) =>
      KEEP_UPPER.has(part)
        ? part
        : part
            .toLowerCase()
            .replace(/(^|[/(.])([a-z])/g, (_, lead: string, letter: string) => lead + letter.toUpperCase())
            .replace(/^Mc([a-z])/, (_, letter: string) => `Mc${letter.toUpperCase()}`),
    )
    .join("-")
}

export function titleCase(text: string) {
  return text
    .split(" ")
    .map((word, index) => (index > 0 && TITLE_SMALL.has(word) ? word.toLowerCase() : titleWord(word)))
    .join(" ")
}

export function stripLocalities(names: string[]) {
  const tokenLists = new Map(names.map((name) => [name, name.split(" ")]))
  const prefixesBySuffix = new Map<string, Set<string>>()

  for (const tokens of tokenLists.values()) {
    if (tokens.length < 2) continue
    const last = tokens[tokens.length - 1].toLowerCase()
    const prefix = tokens.slice(0, -1).join(" ").toLowerCase()
    if (!prefixesBySuffix.has(last)) prefixesBySuffix.set(last, new Set())
    prefixesBySuffix.get(last)!.add(prefix)
  }

  const localities = new Set<string>()
  for (const [suffix, prefixes] of prefixesBySuffix) {
    if (prefixes.size >= 2 && /^[a-z.]+$/.test(suffix)) localities.add(suffix)
  }

  const exposedBefore = new Map<string, Set<string>>()
  for (const tokens of tokenLists.values()) {
    if (tokens.length < 3 || !localities.has(tokens[tokens.length - 1].toLowerCase())) continue
    const word = tokens[tokens.length - 2].toLowerCase()
    if (!exposedBefore.has(word)) exposedBefore.set(word, new Set())
    exposedBefore.get(word)!.add(tokens.slice(0, -2).join(" ").toLowerCase())
  }
  for (const [word, prefixes] of exposedBefore) {
    if (prefixes.size >= 3 && /^[a-z]+$/.test(word)) localities.add(word)
  }

  const result = new Map<string, string>()
  for (const [name, tokens] of tokenLists) {
    const trimmed = [...tokens]
    while (trimmed.length > 1 && localities.has(trimmed[trimmed.length - 1].toLowerCase())) trimmed.pop()
    result.set(name, trimmed.join(" ").replace(/[\s\-–,:&]+$/, ""))
  }
  return result
}

const brand = (pattern: RegExp, name: string, category: Category): Brand => ({ pattern, name, category })

const COMMON_BRANDS: Brand[] = [
  brand(/amazon groce|amazon fresh/i, "Amazon Fresh", "Groceries"),
  brand(/whole ?foods/i, "Whole Foods", "Groceries"),
  brand(/amazon prime|prime video|audible/i, "Amazon Prime", "Subscriptions"),
  brand(/amazon|amzn/i, "Amazon", "Shopping"),
  brand(/apple cash/i, "Apple Cash", "People"),
  brand(/apple\.com|apple com bill|itunes/i, "Apple", "Subscriptions"),
  brand(/uber\s*\*?\s*eats|ubereats/i, "Uber Eats", "Dining"),
  brand(/\buber\b|\bubr\b/i, "Uber", "Transport"),
  brand(/\blyft\b/i, "Lyft", "Transport"),
  brand(/^lime\*|\blime\*/i, "Lime", "Transport"),
  brand(/fetii/i, "Fetii", "Transport"),
  brand(/clipper/i, "Clipper", "Transport"),
  brand(/doordash/i, "DoorDash", "Dining"),
  brand(/grubhub/i, "Grubhub", "Dining"),
  brand(/chick-fil-a/i, "Chick-fil-A", "Dining"),
  brand(/mcdonald/i, "McDonald's", "Dining"),
  brand(/wendy'?s/i, "Wendy's", "Dining"),
  brand(/panda express/i, "Panda Express", "Dining"),
  brand(/wingstop/i, "Wingstop", "Dining"),
  brand(/chipotle/i, "Chipotle", "Dining"),
  brand(/raising canes?/i, "Raising Cane's", "Dining"),
  brand(/taco bell/i, "Taco Bell", "Dining"),
  brand(/whataburger/i, "Whataburger", "Dining"),
  brand(/domino'?s/i, "Domino's", "Dining"),
  brand(/olive garden/i, "Olive Garden", "Dining"),
  brand(/chili'?s/i, "Chili's", "Dining"),
  brand(/popeyes/i, "Popeyes", "Dining"),
  brand(/starbucks/i, "Starbucks", "Dining"),
  brand(/h-e-b\b|\bheb\b/i, "H-E-B", "Groceries"),
  brand(/trader joe/i, "Trader Joe's", "Groceries"),
  brand(/kroger/i, "Kroger", "Groceries"),
  brand(/publix/i, "Publix", "Groceries"),
  brand(/costco/i, "Costco", "Groceries"),
  brand(/target/i, "Target", "Shopping"),
  brand(/wal-?mart|wm superc|^wal\b|walmart/i, "Walmart", "Shopping"),
  brand(/home depot/i, "The Home Depot", "Shopping"),
  brand(/best buy/i, "Best Buy", "Shopping"),
  brand(/\bebay\b/i, "eBay", "Shopping"),
  brand(/men'?s ?wearhouse/i, "Men's Wearhouse", "Shopping"),
  brand(/vineyard vines/i, "Vineyard Vines", "Shopping"),
  brand(/rally house/i, "Rally House", "Shopping"),
  brand(/dollar ?tree/i, "Dollar Tree", "Shopping"),
  brand(/exxon/i, "Exxon", "Gas & convenience"),
  brand(/7-eleven|7-11\b/i, "7-Eleven", "Gas & convenience"),
  brand(/circle ?k/i, "Circle K", "Gas & convenience"),
  brand(/buc-ee/i, "Buc-ee's", "Gas & convenience"),
  brand(/\bshell\b/i, "Shell", "Gas & convenience"),
  brand(/chevron/i, "Chevron", "Gas & convenience"),
  brand(/murphy/i, "Murphy USA", "Gas & convenience"),
  brand(/^qt\b|quiktrip/i, "QuikTrip", "Gas & convenience"),
  brand(/spotify/i, "Spotify", "Subscriptions"),
  brand(/discord/i, "Discord", "Subscriptions"),
  brand(/nytimes|new york times/i, "New York Times", "Subscriptions"),
  brand(/netflix/i, "Netflix", "Subscriptions"),
  brand(/hulu/i, "Hulu", "Subscriptions"),
  brand(/disney ?plus|disney\+/i, "Disney+", "Subscriptions"),
  brand(/youtube/i, "YouTube", "Subscriptions"),
  brand(/rblx plus|roblox premium/i, "Roblox Premium", "Subscriptions"),
  brand(/rblx|roblox/i, "Roblox", "Entertainment"),
  brand(/microsoft\*xbox|\bxbox\b/i, "Xbox", "Entertainment"),
  brand(/playstation/i, "PlayStation", "Entertainment"),
  brand(/steamgames|\bsteam\b/i, "Steam", "Entertainment"),
  brand(/cinemark/i, "Cinemark", "Entertainment"),
  brand(/\bamc\b/i, "AMC Theatres", "Entertainment"),
  brand(/six ?flags/i, "Six Flags", "Entertainment"),
  brand(/openai|chatgpt/i, "OpenAI", "Software"),
  brand(/heroku/i, "Heroku", "Software"),
  brand(/supabase/i, "Supabase", "Software"),
  brand(/vercel/i, "Vercel", "Software"),
  brand(/github/i, "GitHub", "Software"),
  brand(/name-?cheap/i, "Namecheap", "Software"),
  brand(/porkbun/i, "Porkbun", "Software"),
  brand(/grammarly/i, "Grammarly", "Software"),
  brand(/gptzero/i, "GPTZero", "Software"),
  brand(/tradingview/i, "TradingView", "Software"),
  brand(/linkedin/i, "LinkedIn", "Software"),
  brand(/\bwhop\b/i, "Whop", "Software"),
  brand(/robinhood/i, "Robinhood", "Investments"),
  brand(/american air/i, "American Airlines", "Travel"),
  brand(/cvs|walgreens/i, "Pharmacy", "Health"),
  brand(/america'?s ?best/i, "America's Best", "Health"),
  brand(/cash app|square cash/i, "Cash App", "People"),
  brand(/\bchime\b/i, "Chime", "People"),
  brand(/\birs\b|usataxpymt/i, "IRS", "Taxes"),
]

const COMMON_KEYWORDS: Array<[RegExp, Category]> = [
  [/\brent\b|apartment|leasing|property m/i, "Housing"],
  [/payroll|direct dep|salary/i, "Income"],
  [/parking|\bprk\b|toll|bridge|metro|transit|rideshare|car ?wash|auto spa|tesla/i, "Transport"],
  [/university|college|campus|tuition|parchment|chegg|coursera|udemy|textbook/i, "Education"],
  [/airline|airways|\bair\d|hotel|hostel|inn\b|airbnb|vrbo|expedia|booking\.com|airport|travel/i, "Travel"],
  [/pharmacy|clinic|medical|dental|dentistry|hospital|health|fitness|\bgym\b|optical|vision/i, "Health"],
  [/grocery|supermarket|\bmarket\b|\bmart\b|foods\b|safeway|aldi\b|sprouts|wegmans|king soopers|albertsons|meijer/i, "Groceries"],
  [/fuel|\bgas\b|oil\b|petro|valero|texaco|citgo|\bbp\b/i, "Gas & convenience"],
  [/texas roadhouse|jack in the box|einstein|restaurant|cafe|caff|coffee|coff\b|tea\b|boba|pizza|taco|burrito|grill|kitchen|bbq|wings?\b|chicken|bakery|donut|bagel|deli\b|diner|\bpub\b|\bbar\b|burger|sushi|ramen|pho\b|noodle|tex-mex|mexican|italian|indian|thai|asian|waffle|ihop|sonic|potbelly|first watch|cater|eatery|food/i, "Dining"],
  [/ticket|cinema|theat|bowling|golf|arcade|concert|event|museum/i, "Entertainment"],
  [/at&t|\batt\b|verizon|t-mobile|comcast|xfinity|spectrum|electric|utility|water|insurance|geico|progressive|state farm|dues/i, "Bills & dues"],
  [/apparel|clothing|outfitters|boot|tees|shorts|sandals|sunglass|tailor|shop\b|store\b|goods|depot|repair|works\b|ups store|usps/i, "Shopping"],
  [/\.ai\b|\.io\b|software|hosting|domain|cloud|subscripti/i, "Software"],
]

const BRANDS = [...(personalRules.brands ?? []), ...COMMON_BRANDS]

export const KEYWORDS = [...(personalRules.keywords ?? []), ...COMMON_KEYWORDS]

export const matchBrand = (text: string) => BRANDS.find((entry) => entry.pattern.test(text))
