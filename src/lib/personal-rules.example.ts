import type { PersonalRules } from "@/lib/merchants"

const rules: PersonalRules = {
  brands: [{ pattern: /joe'?s corner cafe/i, name: "Joe's Corner Cafe", category: "Dining" }],
  keywords: [[/alumni association|chapter dues/i, "Bills & dues"]],
  keepUpper: ["NYU"],
}

export default rules
