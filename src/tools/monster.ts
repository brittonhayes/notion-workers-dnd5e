import type { Worker } from "@notionhq/workers";
import { j } from "@notionhq/workers/schema-builder";
import { fetchApi, toIndex, formatList, abilityModifier, type APIReference, type APIListResponse } from "../api.js";

interface Monster {
	index: string;
	name: string;
	size: string;
	type: string;
	subtype?: string;
	alignment: string;
	armor_class: Array<{ type: string; value: number }>;
	hit_points: number;
	hit_dice: string;
	hit_points_roll: string;
	speed: Record<string, string>;
	strength: number;
	dexterity: number;
	constitution: number;
	intelligence: number;
	wisdom: number;
	charisma: number;
	proficiencies: Array<{ value: number; proficiency: APIReference }>;
	damage_vulnerabilities: string[];
	damage_resistances: string[];
	damage_immunities: string[];
	condition_immunities: APIReference[];
	senses: Record<string, string | number>;
	languages: string;
	challenge_rating: number;
	xp: number;
	special_abilities?: Array<{ name: string; desc: string }>;
	actions?: Array<{ name: string; desc: string }>;
	legendary_actions?: Array<{ name: string; desc: string }>;
	reactions?: Array<{ name: string; desc: string }>;
}

function formatMonster(m: Monster): string {
	const ac = m.armor_class.map((a) => `${a.value} (${a.type})`).join(", ");
	const speeds = Object.entries(m.speed)
		.map(([k, v]) => `${k} ${v}`)
		.join(", ");

	const abilities = [
		["STR", m.strength],
		["DEX", m.dexterity],
		["CON", m.constitution],
		["INT", m.intelligence],
		["WIS", m.wisdom],
		["CHA", m.charisma],
	] as const;

	const abilityLine = abilities
		.map(([label, score]) => `**${label}** ${score} (${abilityModifier(score)})`)
		.join(" | ");

	const subtype = m.subtype ? ` (${m.subtype})` : "";
	let text = `## ${m.name}\n*${m.size} ${m.type}${subtype}, ${m.alignment}*\n\n`;
	text += `- **AC:** ${ac}\n`;
	text += `- **HP:** ${m.hit_points} (${m.hit_dice})\n`;
	text += `- **Speed:** ${speeds}\n\n`;
	text += `${abilityLine}\n\n`;

	const saves = m.proficiencies
		.filter((p) => p.proficiency.index.startsWith("saving-throw-"))
		.map((p) => `${p.proficiency.name} +${p.value}`);
	const skills = m.proficiencies
		.filter((p) => p.proficiency.index.startsWith("skill-"))
		.map((p) => `${p.proficiency.name} +${p.value}`);

	if (saves.length) text += `- **Saving Throws:** ${saves.join(", ")}\n`;
	if (skills.length) text += `- **Skills:** ${skills.join(", ")}\n`;
	if (m.damage_vulnerabilities.length)
		text += `- **Vulnerabilities:** ${m.damage_vulnerabilities.join(", ")}\n`;
	if (m.damage_resistances.length)
		text += `- **Resistances:** ${m.damage_resistances.join(", ")}\n`;
	if (m.damage_immunities.length)
		text += `- **Damage Immunities:** ${m.damage_immunities.join(", ")}\n`;
	if (m.condition_immunities.length)
		text += `- **Condition Immunities:** ${m.condition_immunities.map((c) => c.name).join(", ")}\n`;

	const senseStr = Object.entries(m.senses)
		.map(([k, v]) => `${k.replace(/_/g, " ")} ${v}`)
		.join(", ");
	text += `- **Senses:** ${senseStr}\n`;
	text += `- **Languages:** ${m.languages || "—"}\n`;
	text += `- **CR:** ${m.challenge_rating} (${m.xp.toLocaleString()} XP)\n`;

	const formatActions = (title: string, actions: Array<{ name: string; desc: string }>) => {
		let s = `\n### ${title}\n`;
		for (const a of actions) {
			s += `**${a.name}.** ${a.desc}\n\n`;
		}
		return s;
	};

	if (m.special_abilities?.length) text += formatActions("Special Abilities", m.special_abilities);
	if (m.actions?.length) text += formatActions("Actions", m.actions);
	if (m.reactions?.length) text += formatActions("Reactions", m.reactions);
	if (m.legendary_actions?.length)
		text += formatActions("Legendary Actions", m.legendary_actions);

	return text;
}

export function register(worker: Worker): void {
	worker.tool("lookupMonster", {
		title: "Lookup Monster",
		description:
			"Look up a D&D 5e monster by name for a full stat block, or browse monsters by challenge rating.",
		schema: j.object({
			name: j.string().describe("Monster name (e.g. 'adult-red-dragon')").nullable(),
			challengeRating: j.number().describe("Challenge rating to filter by").nullable(),
		}),
		execute: async ({ name, challengeRating }) => {
			if (name) {
				try {
					const monster = await fetchApi<Monster>(`/monsters/${toIndex(name)}`);
					return formatMonster(monster);
				} catch {
					return `Could not find monster "${name}". Try browsing by challenge rating instead.`;
				}
			}

			let path = "/monsters";
			if (challengeRating !== null) path += `?challenge_rating=${challengeRating}`;

			const list = await fetchApi<APIListResponse>(path);
			if (list.count === 0) return "No monsters found matching that challenge rating.";
			return `## Monsters${challengeRating !== null ? ` (CR ${challengeRating})` : ""}\n${formatList(list.results, list.count)}`;
		},
	});
}
