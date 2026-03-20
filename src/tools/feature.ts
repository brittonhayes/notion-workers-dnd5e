import type { Worker } from "@notionhq/workers";
import { j } from "@notionhq/workers/schema-builder";
import { fetchApi, toIndex, type APIReference } from "../api.js";

interface Feature {
	index: string;
	name: string;
	desc: string[];
	level?: number;
	class?: APIReference;
	subclass?: APIReference;
	prerequisites?: Array<{ type: string; level?: number; feature?: APIReference }>;
}

interface Feat {
	index: string;
	name: string;
	desc: string[];
	prerequisites?: Array<{
		ability_score?: APIReference;
		minimum_score?: number;
	}>;
}

interface Trait {
	index: string;
	name: string;
	desc: string[];
	races: APIReference[];
	subraces?: APIReference[];
	proficiencies?: APIReference[];
}

interface Proficiency {
	index: string;
	name: string;
	type: string;
	classes: APIReference[];
	races: APIReference[];
}

const FEATURE_ENDPOINTS = ["features", "feats", "traits", "proficiencies"] as const;

const FEATURE_TYPE_MAP: Record<string, string> = {
	feature: "features",
	feat: "feats",
	trait: "traits",
	proficiency: "proficiencies",
};

function formatFeature(f: Feature): string {
	let text = `## ${f.name}\n`;
	if (f.class) text += `*${f.class.name}`;
	if (f.level) text += ` (Level ${f.level})`;
	if (f.class) text += `*\n`;
	text += `\n${f.desc.join("\n\n")}`;
	return text;
}

function formatFeat(f: Feat): string {
	let text = `## ${f.name}\n*Feat*\n\n`;
	text += f.desc.join("\n\n");
	if (f.prerequisites?.length) {
		const prereqs = f.prerequisites
			.map((p) => {
				if (p.ability_score && p.minimum_score) {
					return `${p.ability_score.name} ${p.minimum_score}+`;
				}
				return null;
			})
			.filter(Boolean);
		if (prereqs.length) text += `\n\n**Prerequisites:** ${prereqs.join(", ")}`;
	}
	return text;
}

function formatTrait(t: Trait): string {
	let text = `## ${t.name}\n`;
	if (t.races.length) {
		text += `*${t.races.map((r) => r.name).join(", ")}*\n`;
	}
	text += `\n${t.desc.join("\n\n")}`;
	if (t.proficiencies?.length) {
		text += `\n\n**Proficiencies:** ${t.proficiencies.map((p) => p.name).join(", ")}`;
	}
	return text;
}

function formatProficiency(p: Proficiency): string {
	let text = `## ${p.name}\n*${p.type}*\n`;
	if (p.classes.length) text += `\n**Classes:** ${p.classes.map((c) => c.name).join(", ")}`;
	if (p.races.length) text += `\n**Races:** ${p.races.map((r) => r.name).join(", ")}`;
	return text;
}

function resolveFormatter(endpoint: string, data: Feature | Feat | Trait | Proficiency): string {
	if (endpoint === "feats") return formatFeat(data as Feat);
	if (endpoint === "traits") return formatTrait(data as Trait);
	if (endpoint === "proficiencies") return formatProficiency(data as Proficiency);
	return formatFeature(data as Feature);
}

export function register(worker: Worker): void {
	worker.tool("lookupFeature", {
		title: "Lookup Feature",
		description:
			"Look up a D&D 5e class feature, feat, racial trait, or proficiency by name.",
		schema: j.object({
			name: j.string().describe("Feature name (e.g. 'action-surge-1-use', 'grappler')"),
			type: j
				.string()
				.describe("Type to search: feature, feat, trait, proficiency")
				.nullable(),
		}),
		execute: async ({ name, type }) => {
			const index = toIndex(name);

			if (type) {
				const endpoint = FEATURE_TYPE_MAP[type] ?? type;
				try {
					const data = await fetchApi<Feature | Feat | Trait | Proficiency>(
						`/${endpoint}/${index}`
					);
					return resolveFormatter(endpoint, data);
				} catch {
					return `Could not find "${name}" in ${type}s.`;
				}
			}

			for (const ep of FEATURE_ENDPOINTS) {
				try {
					const data = await fetchApi<Feature | Feat | Trait | Proficiency>(`/${ep}/${index}`);
					return resolveFormatter(ep, data);
				} catch {
					continue;
				}
			}

			return `Could not find "${name}". Try specifying a type (feature, feat, trait, proficiency).`;
		},
	});
}
