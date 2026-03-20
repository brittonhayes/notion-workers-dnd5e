import type { Worker } from "@notionhq/workers";
import { j } from "@notionhq/workers/schema-builder";
import { fetchApi, toIndex, formatList, type APIReference, type APIListResponse } from "../api.js";

interface Subclass {
	index: string;
	name: string;
	class: APIReference;
	subclass_flavor: string;
	desc: string[];
	spells: Array<{
		spell: APIReference;
		prerequisites: Array<{ index: string; name: string }>;
	}>;
}

interface SubclassLevel {
	level: number;
	features: APIReference[];
	class: APIReference;
	subclass: APIReference;
}

function formatSubclass(s: Subclass): string {
	let text = `## ${s.name}\n*${s.class.name} — ${s.subclass_flavor}*\n\n`;
	text += s.desc.join("\n\n");

	if (s.spells.length) {
		text += `\n\n### Subclass Spells\n`;
		for (const sp of s.spells) {
			const prereq = sp.prerequisites.map((p) => p.name).join(", ");
			text += `- ${sp.spell.name}${prereq ? ` (${prereq})` : ""}\n`;
		}
	}

	return text;
}

function formatSubclassLevels(levels: SubclassLevel[], name: string): string {
	let text = `\n### ${name} — Level Progression\n`;
	for (const lv of levels) {
		if (lv.features.length) {
			text += `\n**Level ${lv.level}:** ${lv.features.map((f) => f.name).join(", ")}\n`;
		}
	}
	return text;
}

export function register(worker: Worker): void {
	worker.tool("lookupSubclass", {
		title: "Lookup Subclass",
		description:
			"Look up a D&D 5e subclass by name for description, spells, and level progression (e.g. 'evocation', 'berserker', 'life').",
		schema: j.object({
			name: j.string().describe("Subclass name (e.g. 'evocation', 'champion', 'life')"),
			showLevels: j.boolean().describe("If true, include level-by-level feature progression").nullable(),
		}),
		execute: async ({ name, showLevels }) => {
			const index = toIndex(name);

			let result: string;
			try {
				const sc = await fetchApi<Subclass>(`/subclasses/${index}`);
				result = formatSubclass(sc);
			} catch {
				const list = await fetchApi<APIListResponse>("/subclasses");
				return `Could not find subclass "${name}". Available subclasses:\n${formatList(list.results, list.count)}`;
			}

			if (showLevels) {
				try {
					const levels = await fetchApi<SubclassLevel[]>(`/subclasses/${index}/levels`);
					result += formatSubclassLevels(levels, name);
				} catch {
					result += "\n*Could not retrieve level progression.*";
				}
			}

			return result;
		},
	});
}
