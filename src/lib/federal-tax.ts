type TaxRules = { standardDeduction: number; socialSecurityWageBase: number; brackets: Array<[floor: number, rate: number]> }

const RULES_BY_YEAR: Record<number, TaxRules> = {
  2026: {
    standardDeduction: 16_100,
    socialSecurityWageBase: 184_500,
    brackets: [[0, 0.1], [12_400, 0.12], [50_400, 0.22], [105_700, 0.24], [201_775, 0.32], [256_225, 0.35], [640_600, 0.37]],
  },
  2027: {
    standardDeduction: 16_600,
    socialSecurityWageBase: 192_300,
    brackets: [[0, 0.1], [12_800, 0.12], [52_025, 0.22], [109_125, 0.24], [208_325, 0.32], [264_550, 0.35], [661_375, 0.37]],
  },
}

const KNOWN_YEARS = Object.keys(RULES_BY_YEAR).map(Number)
const SELF_EMPLOYMENT_SHARE = 0.9235
const SELF_EMPLOYMENT_MINIMUM = 400
const SOCIAL_SECURITY_RATE = 0.124
const MEDICARE_RATE = 0.029
const QBI_RATE = 0.2

export type FederalTax = { selfEmployment: number; income: number; total: number }

export const rulesYearFor = (year: number) => Math.min(Math.max(year, Math.min(...KNOWN_YEARS)), Math.max(...KNOWN_YEARS))

export function federalTax(pay: number, expenses: number, deductions: number, year: number): FederalTax {
  const rules = RULES_BY_YEAR[rulesYearFor(year)]
  const profit = Math.max(0, pay - expenses)
  const earnings = profit * SELF_EMPLOYMENT_SHARE
  const selfEmployment =
    earnings < SELF_EMPLOYMENT_MINIMUM ? 0 : Math.min(earnings, rules.socialSecurityWageBase) * SOCIAL_SECURITY_RATE + earnings * MEDICARE_RATE
  const beforeQbi = Math.max(0, profit - selfEmployment / 2 - deductions - rules.standardDeduction)
  // The QBI deduction is capped at 20% of taxable income, which is always below business income here
  const taxable = beforeQbi * (1 - QBI_RATE)
  const income = rules.brackets.reduce((sum, [floor, rate], index) => {
    const ceiling = rules.brackets[index + 1]?.[0] ?? Number.POSITIVE_INFINITY
    return sum + Math.max(0, Math.min(taxable, ceiling) - floor) * rate
  }, 0)
  return { selfEmployment, income, total: selfEmployment + income }
}
