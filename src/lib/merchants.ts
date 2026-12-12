import type { Category } from "@/lib/types"

export type Brand = { pattern: RegExp; name: string; category: Category }
export type PersonalRules = { brands?: Brand[]; keywords?: Array<[RegExp, Category]>; keepUpper?: string[] }

const personalRules: PersonalRules =
  Object.values(import.meta.glob<PersonalRules>("./personal-rules.ts", { eager: true, import: "default" }))[0] ?? {}

const KEEP_UPPER = new Set([
  ...["LLC", "USA", "IRS", "AMC", "ATM", "BBQ", "CVS", "HEB", "UPS", "USPS", "AI", "II", "III", "IV", "XII", "TX", "SF", "LA", "NY", "QT", "WM"],
  ...(personalRules.keepUpper ?? []),
])
const TITLE_SMALL = new Set(["THE", "OF", "AND", "INC", "INC.", "CO", "CO."])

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
const PERSONAL_KEYWORDS = personalRules.keywords ?? []

const findKeyword = (rules: Array<[RegExp, Category]>, text: string) => rules.find(([pattern]) => pattern.test(text))?.[1]

export const matchBrand = (text: string) => BRANDS.find((entry) => entry.pattern.test(text))

export const matchPersonalKeyword = (text: string) => findKeyword(PERSONAL_KEYWORDS, text)

export const matchCommonKeyword = (text: string) => findKeyword(COMMON_KEYWORDS, text)
