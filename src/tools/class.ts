import type { Worker } from "@notionhq/workers";
import { j } from "@notionhq/workers/schema-builder";
import { fetchApi, toIndex, formatList, type APIReference, type APIListResponse } from "../api.js";

interface DndClass {
	index: string;
	name: string;
	hit_die: number;
	proficiency_choices: Array<{ desc: string }>;
	proficiencies: APIReference[];
	saving_throws: APIReference[];
	subclasses: APIReference[];
	spellcasting?: {
		level: number;
		spellcasting_ability: APIReference;
	};
}

interface LevelFeatures {
	level: number;
	ability_score_bonuses: number;
	prof_bonus: number;
	features: APIReference[];
	class_specific?: Record<string, unknown>;
}

interface MultiClassing {
	prerequisite_options?: {
		choose: number;
		from: {
			options: Array<{
				ability_score: APIReference;
				minimum_score: number;
			}>;
		};
	};
	prerequisites?: Array<{
		ability_score: APIReference;
		minimum_score: number;
	}>;
	proficiencies: APIReference[];
}

function formatClass(c: DndClass): string {
	let text = `## ${c.name}\n\n`;
	text += `- **Hit Die:** d${c.hit_die}\n`;
	text += `- **Saving Throws:** ${c.saving_throws.map((s) => s.name).join(", ")}\n`;
	text += `- **Proficiencies:** ${c.proficiencies.map((p) => p.name).join(", ") || "—"}\n`;

	if (c.proficiency_choices?.length) {
		for (const choice of c.proficiency_choices) {
			text += `- **Choice:** ${choice.desc}\n`;
		}
	}

	if (c.spellcasting) {
		text += `- **Spellcasting Ability:** ${c.spellcasting.spellcasting_ability.name} (from level ${c.spellcasting.level})\n`;
	}

	if (c.subclasses.length) {
		text += `\n**Subclasses:** ${c.subclasses.map((s) => s.name).join(", ")}\n`;
	}

	return text;
}

function formatLevelFeatures(lf: LevelFeatures, className: string): string {
	let text = `## ${className} — Level ${lf.level}\n\n`;
	text += `- **Proficiency Bonus:** +${lf.prof_bonus}\n`;
	if (lf.ability_score_bonuses) {
		text += `- **Ability Score Bonuses:** ${lf.ability_score_bonuses}\n`;
	}
	if (lf.features.length) {
		text += `\n**Features:**\n${lf.features.map((f) => `- ${f.name}`).join("\n")}\n`;
	}
	return text;
}

function formatMultiClassing(mc: MultiClassing): string {
	let text = "\n### Multi-classing\n";

	const prereqs = mc.prerequisites ?? mc.prerequisite_options?.from.options ?? [];
	if (prereqs.length) {
		const choose = mc.prerequisite_options?.choose;
		const prereqStr = prereqs
			.map((p) => `${p.ability_score.name} ${p.minimum_score}+`)
			.join(", ");
		if (choose && choose < prereqs.length) {
			text += `- **Prerequisites (choose ${choose}):** ${prereqStr}\n`;
		} else {
			text += `- **Prerequisites:** ${prereqStr}\n`;
		}
	}

	if (mc.proficiencies.length) {
		text += `- **Proficiencies Gained:** ${mc.proficiencies.map((p) => p.name).join(", ")}\n`;
	}

	return text;
}

export function register(worker: Worker): void {
	worker.tool("lookupClass", {
		title: "Lookup Class",
		description:
			"Look up a D&D 5e class for hit dice, proficiencies, subclasses, multi-classing requirements, features, and spells.",
		schema: j.object({
			name: j.string().describe("Class name (e.g. 'wizard')"),
			level: j.number().describe("Class level (1-20) to get features for").nullable(),
			showSpells: j.boolean().describe("If true, show the class spell list").nullable(),
			showFeatures: j.boolean().describe("If true, show all class features").nullable(),
			showMulticlassing: j.boolean().describe("If true, show multi-classing prerequisites and proficiencies").nullable(),
		}),
		execute: async ({ name, level, showSpells, showFeatures, showMulticlassing }) => {
			const index = toIndex(name);
			let result: string;

			try {
				const cls = await fetchApi<DndClass>(`/classes/${index}`);
				result = formatClass(cls);
			} catch {
				return `Could not find class "${name}".`;
			}

			if (showMulticlassing) {
				try {
					const mc = await fetchApi<MultiClassing>(`/classes/${index}/multi-classing`);
					result += formatMultiClassing(mc);
				} catch {
					result += "\n*Could not retrieve multi-classing info.*";
				}
			}

			if (level !== null) {
				try {
					const lf = await fetchApi<LevelFeatures>(`/classes/${index}/levels/${level}`);
					result += "\n" + formatLevelFeatures(lf, name);
				} catch {
					result += `\n*Could not find level ${level} features.*`;
				}
			}

			if (showFeatures) {
				try {
					const features = await fetchApi<APIListResponse>(`/classes/${index}/features`);
					if (features.count > 0) {
						result += `\n## ${name} Features\n${formatList(features.results, features.count)}`;
					} else {
						result += "\n*No features found for this class.*";
					}
				} catch {
					result += "\n*Could not retrieve features list.*";
				}
			}

			if (showSpells) {
				try {
					const spells = await fetchApi<APIListResponse>(`/classes/${index}/spells`);
					if (spells.count > 0) {
						result += `\n## ${name} Spells\n${formatList(spells.results, spells.count)}`;
					} else {
						result += "\n*This class has no spells.*";
					}
				} catch {
					result += "\n*Could not retrieve spell list for this class.*";
				}
			}

			return result;
		},
	});
}
