import type { Worker } from "@notionhq/workers";
import { j } from "@notionhq/workers/schema-builder";
import { fetchApi, toIndex, formatList, type APIReference, type APIListResponse } from "../api.js";

interface OptionChoice {
	choose: number;
	type: string;
	from: {
		option_set_type: string;
		options?: Array<{ option_type: string; string?: string; desc?: string }>;
		resource_list_url?: string;
	};
}

interface Background {
	index: string;
	name: string;
	starting_proficiencies: APIReference[];
	language_options?: OptionChoice;
	starting_equipment: Array<{ equipment: APIReference; quantity: number }>;
	starting_equipment_options?: Array<{
		choose: number;
		from: { equipment_category?: APIReference };
	}>;
	feature: { name: string; desc: string[] };
	personality_traits: OptionChoice;
	ideals: OptionChoice;
	bonds: OptionChoice;
	flaws: OptionChoice;
}

function formatOptionStrings(choice: OptionChoice): string[] {
	if (choice.from.options) {
		return choice.from.options
			.map((o) => o.string ?? o.desc ?? "")
			.filter(Boolean);
	}
	return [];
}

function formatBackground(b: Background): string {
	let text = `## ${b.name}\n\n`;

	if (b.starting_proficiencies.length) {
		text += `- **Proficiencies:** ${b.starting_proficiencies.map((p) => p.name).join(", ")}\n`;
	}

	if (b.language_options) {
		text += `- **Languages:** Choose ${b.language_options.choose}\n`;
	}

	if (b.starting_equipment.length) {
		const items = b.starting_equipment.map(
			(e) => `${e.equipment.name}${e.quantity > 1 ? ` (x${e.quantity})` : ""}`
		);
		text += `- **Starting Equipment:** ${items.join(", ")}\n`;
	}

	if (b.starting_equipment_options?.length) {
		for (const opt of b.starting_equipment_options) {
			if (opt.from.equipment_category) {
				text += `- **Equipment Choice:** Choose ${opt.choose} from ${opt.from.equipment_category.name}\n`;
			}
		}
	}

	text += `\n### ${b.feature.name}\n${b.feature.desc.join("\n\n")}\n`;

	const traits = formatOptionStrings(b.personality_traits);
	if (traits.length) {
		text += `\n### Personality Traits\n${traits.map((t) => `- ${t}`).join("\n")}\n`;
	}

	const ideals = formatOptionStrings(b.ideals);
	if (ideals.length) {
		text += `\n### Ideals\n${ideals.map((i) => `- ${i}`).join("\n")}\n`;
	}

	const bonds = formatOptionStrings(b.bonds);
	if (bonds.length) {
		text += `\n### Bonds\n${bonds.map((bo) => `- ${bo}`).join("\n")}\n`;
	}

	const flaws = formatOptionStrings(b.flaws);
	if (flaws.length) {
		text += `\n### Flaws\n${flaws.map((f) => `- ${f}`).join("\n")}\n`;
	}

	return text;
}

export function register(worker: Worker): void {
	worker.tool("lookupBackground", {
		title: "Lookup Background",
		description:
			"Look up a D&D 5e character background by name for proficiencies, equipment, feature, and roleplay traits. Call with no name to list all backgrounds.",
		schema: j.object({
			name: j.string().describe("Background name (e.g. 'acolyte')").nullable(),
		}),
		execute: async ({ name }) => {
			if (name) {
				try {
					const bg = await fetchApi<Background>(`/backgrounds/${toIndex(name)}`);
					return formatBackground(bg);
				} catch {
					return `Could not find background "${name}". Try calling with no name to see all backgrounds.`;
				}
			}

			const list = await fetchApi<APIListResponse>("/backgrounds");
			return `## Backgrounds\n${formatList(list.results, list.count)}`;
		},
	});
}
