import type { FilingStatus } from "@/lib/finance-data"

type TaxRules = { socialSecurityWageBase: number; standardDeduction: Record<FilingStatus, number>; bracketFloors: Record<FilingStatus, number[]> }

const RATES = [0.1, 0.12, 0.22, 0.24, 0.32, 0.35, 0.37]

const RULES_BY_YEAR: Record<number, TaxRules> = {
  2026: {
    socialSecurityWageBase: 184_500,
    standardDeduction: { single: 16_100, joint: 32_200, head: 24_150 },
    bracketFloors: {
      single: [0, 12_400, 50_400, 105_700, 201_775, 256_225, 640_600],
      joint: [0, 24_800, 100_800, 211_400, 403_550, 512_450, 768_700],
      head: [0, 17_700, 67_450, 105_700, 201_750, 256_200, 640_600],
    },
  },
  2027: {
    socialSecurityWageBase: 192_300,
    standardDeduction: { single: 16_600, joint: 33_200, head: 24_925 },
    bracketFloors: {
      single: [0, 12_800, 52_025, 109_125, 208_325, 264_550, 661_375],
      joint: [0, 25_600, 104_050, 218_250, 416_650, 529_100, 793_650],
      head: [0, 18_250, 69_650, 109_100, 208_300, 264_550, 661_350],
    },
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

type TaxInput = { pay: number; expenses: number; deductions: number; status: FilingStatus; year: number }

export function federalTax({ pay, expenses, deductions, status, year }: TaxInput): FederalTax {
  const rules = RULES_BY_YEAR[rulesYearFor(year)]
  const floors = rules.bracketFloors[status]
  const profit = Math.max(0, pay - expenses)
  const earnings = profit * SELF_EMPLOYMENT_SHARE
  const selfEmployment =
    earnings < SELF_EMPLOYMENT_MINIMUM ? 0 : Math.min(earnings, rules.socialSecurityWageBase) * SOCIAL_SECURITY_RATE + earnings * MEDICARE_RATE
  const beforeQbi = Math.max(0, profit - selfEmployment / 2 - deductions - rules.standardDeduction[status])
  // The QBI deduction is capped at 20% of taxable income, which is always below business income here
  const taxable = beforeQbi * (1 - QBI_RATE)
  const income = floors.reduce((sum, floor, index) => sum + Math.max(0, Math.min(taxable, floors[index + 1] ?? Number.POSITIVE_INFINITY) - floor) * RATES[index], 0)
  return { selfEmployment, income, total: selfEmployment + income }
}
