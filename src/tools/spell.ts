import type { Worker } from "@notionhq/workers";
import { j } from "@notionhq/workers/schema-builder";
import { fetchApi, toIndex, formatList, type APIReference, type APIListResponse } from "../api.js";

interface Spell {
	index: string;
	name: string;
	level: number;
	school: APIReference;
	casting_time: string;
	range: string;
	components: string[];
	material?: string;
	duration: string;
	concentration: boolean;
	ritual: boolean;
	desc: string[];
	higher_level?: string[];
	damage?: {
		damage_type?: APIReference;
		damage_at_slot_level?: Record<string, string>;
		damage_at_character_level?: Record<string, string>;
	};
	dc?: { dc_type: APIReference; dc_success: string };
	classes: APIReference[];
	subclasses: APIReference[];
}

function formatSpell(s: Spell): string {
	const levelStr = s.level === 0 ? `${s.school.name} cantrip` : `Level ${s.level} ${s.school.name}`;
	const tags: string[] = [];
	if (s.ritual) tags.push("ritual");
	if (s.concentration) tags.push("concentration");
	const tagStr = tags.length ? ` *(${tags.join(", ")})* ` : "";

	let text = `## ${s.name}\n*${levelStr}*${tagStr}\n\n`;
	text += `- **Casting Time:** ${s.casting_time}\n`;
	text += `- **Range:** ${s.range}\n`;
	text += `- **Components:** ${s.components.join(", ")}${s.material ? ` (${s.material})` : ""}\n`;
	text += `- **Duration:** ${s.concentration ? "Concentration, " : ""}${s.duration}\n`;
	text += `- **Classes:** ${s.classes.map((c) => c.name).join(", ")}\n\n`;
	text += s.desc.join("\n\n");

	if (s.higher_level?.length) {
		text += `\n\n**At Higher Levels.** ${s.higher_level.join("\n\n")}`;
	}

	if (s.damage) {
		const dmgType = s.damage.damage_type?.name ?? "untyped";
		const table = s.damage.damage_at_slot_level ?? s.damage.damage_at_character_level;
		if (table) {
			const entries = Object.entries(table)
				.slice(0, 10)
				.map(([k, v]) => `${k}: ${v}`)
				.join(", ");
			text += `\n\n**Damage (${dmgType}):** ${entries}`;
		}
	}

	return text;
}

export function register(worker: Worker): void {
	worker.tool("lookupSpell", {
		title: "Lookup Spell",
		description:
			"Look up a D&D 5e spell by name for full details, or browse spells by level (0-9) and/or school of magic.",
		schema: j.object({
			name: j.string().describe("Spell name to look up (e.g. 'fireball')").nullable(),
			level: j.number().describe("Spell level 0-9 to filter by").nullable(),
			school: j
				.string()
				.describe("School of magic to filter by (e.g. 'evocation')")
				.nullable(),
		}),
		execute: async ({ name, level, school }) => {
			if (name) {
				try {
					const spell = await fetchApi<Spell>(`/spells/${toIndex(name)}`);
					return formatSpell(spell);
				} catch {
					return `Could not find spell "${name}". Try searching by level instead.`;
				}
			}

			let path = "/spells";
			const params: string[] = [];
			if (level !== null) params.push(`level=${level}`);
			if (school) params.push(`school=${toIndex(school)}`);
			if (params.length) path += `?${params.join("&")}`;

			const list = await fetchApi<APIListResponse>(path);
			if (list.count === 0) return "No spells found matching those filters.";
			const header = level !== null ? `## Level ${level} Spells` : "## Spells";
			return `${header}\n${formatList(list.results, list.count)}`;
		},
	});
}
