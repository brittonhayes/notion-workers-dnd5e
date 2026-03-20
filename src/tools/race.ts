import type { Worker } from "@notionhq/workers";
import { j } from "@notionhq/workers/schema-builder";
import { fetchApi, toIndex, type APIReference } from "../api.js";

interface Race {
	index: string;
	name: string;
	speed: number;
	size: string;
	size_description: string;
	ability_bonuses: Array<{ ability_score: APIReference; bonus: number }>;
	alignment: string;
	age: string;
	languages: APIReference[];
	language_desc: string;
	traits: APIReference[];
	subraces?: APIReference[];
	starting_proficiencies?: APIReference[];
}

function formatRace(r: Race): string {
	let text = `## ${r.name}\n\n`;
	text += `- **Speed:** ${r.speed} ft.\n`;
	text += `- **Size:** ${r.size}\n`;

	if (r.ability_bonuses.length) {
		const bonuses = r.ability_bonuses
			.map((b) => `${b.ability_score.name} +${b.bonus}`)
			.join(", ");
		text += `- **Ability Bonuses:** ${bonuses}\n`;
	}

	text += `- **Languages:** ${r.languages.map((l) => l.name).join(", ")}\n`;

	if (r.traits.length) {
		text += `\n**Traits:** ${r.traits.map((t) => t.name).join(", ")}\n`;
	}

	if (r.starting_proficiencies?.length) {
		text += `**Proficiencies:** ${r.starting_proficiencies.map((p) => p.name).join(", ")}\n`;
	}

	if (r.subraces?.length) {
		text += `\n**Subraces:** ${r.subraces.map((s) => s.name).join(", ")}\n`;
	}

	if (r.alignment) text += `\n*${r.alignment}*\n`;
	if (r.age) text += `\n*${r.age}*\n`;

	return text;
}

export function register(worker: Worker): void {
	worker.tool("lookupRace", {
		title: "Lookup Race",
		description:
			"Look up a D&D 5e race or subrace for ability bonuses, speed, traits, and languages.",
		schema: j.object({
			name: j.string().describe("Race or subrace name (e.g. 'elf', 'high-elf')"),
		}),
		execute: async ({ name }) => {
			const index = toIndex(name);

			try {
				const race = await fetchApi<Race>(`/races/${index}`);
				return formatRace(race);
			} catch {
				try {
					const subrace = await fetchApi<Race>(`/subraces/${index}`);
					return formatRace(subrace);
				} catch {
					return `Could not find race or subrace "${name}".`;
				}
			}
		},
	});
}
