import type { Worker } from "@notionhq/workers";
import { j } from "@notionhq/workers/schema-builder";
import { fetchApi, toIndex, formatList, type APIReference, type APIListResponse } from "../api.js";

interface Equipment {
	index: string;
	name: string;
	equipment_category: APIReference;
	cost?: { quantity: number; unit: string };
	weight?: number;
	desc?: string[];
	damage?: { damage_dice: string; damage_type: APIReference };
	armor_class?: { base: number; dex_bonus: boolean; max_bonus?: number };
	properties?: APIReference[];
	category_range?: string;
	weapon_range?: string;
	range?: { normal: number; long?: number };
}

interface MagicItem {
	index: string;
	name: string;
	desc: string[];
	rarity: { name: string };
	equipment_category: APIReference;
	variants?: APIReference[];
}

function formatEquipment(e: Equipment): string {
	let text = `## ${e.name}\n*${e.equipment_category.name}*\n\n`;

	if (e.cost) text += `- **Cost:** ${e.cost.quantity} ${e.cost.unit}\n`;
	if (e.weight) text += `- **Weight:** ${e.weight} lb.\n`;

	if (e.damage) {
		text += `- **Damage:** ${e.damage.damage_dice} ${e.damage.damage_type.name}\n`;
	}

	if (e.weapon_range) text += `- **Range:** ${e.weapon_range}`;
	if (e.range) {
		text += ` (${e.range.normal}`;
		if (e.range.long) text += `/${e.range.long}`;
		text += ` ft.)`;
	}
	if (e.weapon_range || e.range) text += "\n";

	if (e.armor_class) {
		let acStr = `${e.armor_class.base}`;
		if (e.armor_class.dex_bonus) {
			acStr += " + Dex";
			if (e.armor_class.max_bonus) acStr += ` (max ${e.armor_class.max_bonus})`;
		}
		text += `- **AC:** ${acStr}\n`;
	}

	if (e.properties?.length) {
		text += `- **Properties:** ${e.properties.map((p) => p.name).join(", ")}\n`;
	}

	if (e.desc?.length) text += `\n${e.desc.join("\n\n")}\n`;

	return text;
}

function formatMagicItem(m: MagicItem): string {
	let text = `## ${m.name}\n*${m.equipment_category.name}, ${m.rarity.name}*\n\n`;
	text += m.desc.join("\n\n");
	if (m.variants?.length) {
		text += `\n\n**Variants:** ${m.variants.map((v) => v.name).join(", ")}`;
	}
	return text;
}

export function register(worker: Worker): void {
	worker.tool("lookupEquipment", {
		title: "Lookup Equipment",
		description:
			"Look up D&D 5e equipment or magic items by name. Browse equipment categories or search for magic items.",
		schema: j.object({
			name: j.string().describe("Item name (e.g. 'longsword', 'bag-of-holding')").nullable(),
			category: j
				.string()
				.describe("Equipment category to browse (e.g. 'weapon', 'armor')")
				.nullable(),
			magicItem: j.boolean().describe("If true, search magic items instead of mundane equipment").nullable(),
		}),
		execute: async ({ name, category, magicItem }) => {
			if (name) {
				const index = toIndex(name);
				if (magicItem) {
					try {
						const item = await fetchApi<MagicItem>(`/magic-items/${index}`);
						return formatMagicItem(item);
					} catch {
						return `Could not find magic item "${name}".`;
					}
				}

				try {
					const equip = await fetchApi<Equipment>(`/equipment/${index}`);
					return formatEquipment(equip);
				} catch {
					try {
						const item = await fetchApi<MagicItem>(`/magic-items/${index}`);
						return formatMagicItem(item);
					} catch {
						return `Could not find equipment "${name}". Try specifying a category to browse.`;
					}
				}
			}

			if (category) {
				const index = toIndex(category);
				try {
					const cat = await fetchApi<{ equipment: APIReference[] }>(
						`/equipment-categories/${index}`
					);
					return `## ${category}\n${formatList(cat.equipment, cat.equipment.length)}`;
				} catch {
					return `Could not find category "${category}". Use this tool with no params to see all categories.`;
				}
			}

			const cats = await fetchApi<APIListResponse>("/equipment-categories");
			return `## Equipment Categories\n${formatList(cats.results, cats.count)}`;
		},
	});
}
