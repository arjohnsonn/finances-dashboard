export const CADENCES = [
  { label: "Weekly", min: 6, max: 8, period: 7 },
  { label: "Every 2 weeks", min: 13, max: 16, period: 14 },
  { label: "Monthly", min: 26, max: 35, period: 30.44 },
  { label: "Quarterly", min: 85, max: 100, period: 91.31 },
  { label: "Yearly", min: 350, max: 380, period: 365.25 },
]

export const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

export const cadenceFor = (days: number) => CADENCES.find((entry) => days >= entry.min && days <= entry.max)
