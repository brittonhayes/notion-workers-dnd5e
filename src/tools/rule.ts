import type { Worker } from "@notionhq/workers";
import { j } from "@notionhq/workers/schema-builder";
import { fetchApi, toIndex } from "../api.js";

interface RuleDetail {
	index: string;
	name: string;
	desc: string | string[];
}

const RULE_CATEGORIES = [
	"conditions",
	"skills",
	"ability-scores",
	"damage-types",
	"alignments",
	"languages",
	"weapon-properties",
	"magic-schools",
	"rule-sections",
	"rules",
] as const;

const CATEGORY_MAP: Record<string, string> = {
	condition: "conditions",
	skill: "skills",
	"ability-score": "ability-scores",
	"damage-type": "damage-types",
	alignment: "alignments",
	language: "languages",
	"weapon-property": "weapon-properties",
	"magic-school": "magic-schools",
	rule: "rules",
	"rule-section": "rule-sections",
};

function formatRule(r: RuleDetail): string {
	const desc = Array.isArray(r.desc) ? r.desc.join("\n\n") : r.desc;
	return `## ${r.name}\n\n${desc}`;
}

export function register(worker: Worker): void {
	worker.tool("lookupRule", {
		title: "Lookup Rule",
		description:
			"Look up a D&D 5e rule, condition, skill, ability score, damage type, alignment, language, weapon property, or magic school by topic.",
		schema: j.object({
			topic: j.string().describe("The topic to look up (e.g. 'stunned', 'athletics', 'fire')"),
			category: j
				.string()
				.describe(
					"Category to search: condition, skill, ability-score, damage-type, alignment, language, weapon-property, magic-school, rule, rule-section"
				)
				.nullable(),
		}),
		execute: async ({ topic, category }) => {
			const index = toIndex(topic);

			if (category) {
				const endpoint = CATEGORY_MAP[category] ?? category;
				try {
					const rule = await fetchApi<RuleDetail>(`/${endpoint}/${index}`);
					return formatRule(rule);
				} catch {
					return `Could not find "${topic}" in ${category}.`;
				}
			}

			for (const cat of RULE_CATEGORIES) {
				try {
					const rule = await fetchApi<RuleDetail>(`/${cat}/${index}`);
					return formatRule(rule);
				} catch {
					continue;
				}
			}

			return `Could not find "${topic}" in any category. Try specifying a category (condition, skill, ability-score, damage-type, alignment, language, weapon-property, magic-school, rule, rule-section).`;
		},
	});
}
