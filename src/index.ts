import { Worker } from "@notionhq/workers";
import { j } from "@notionhq/workers/schema-builder";

const worker = new Worker();
export default worker;

// ── Constants & Helpers ─────────────────────────────────────────────

const BASE_URL = "https://www.dnd5eapi.co/api/2014";

interface APIReference {
	index: string;
	name: string;
	url: string;
}

interface APIListResponse {
	count: number;
	results: APIReference[];
}

async function fetchApi<T>(path: string): Promise<T> {
	const url = `${BASE_URL}${path}`;
	const res = await fetch(url);
	if (!res.ok) {
		if (res.status === 404) {
			throw new Error(`Not found: ${path}`);
		}
		throw new Error(`API error ${res.status}: ${path}`);
	}
	return res.json() as Promise<T>;
}

function toIndex(name: string): string {
	return name
		.toLowerCase()
		.replace(/['']/g, "")
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-|-$/g, "");
}

function formatList(items: APIReference[], total: number): string {
	const MAX = 25;
	const shown = items.slice(0, MAX);
	const lines = shown.map((i) => `- ${i.name}`);
	if (total > MAX) {
		lines.push(`\n*Showing ${MAX} of ${total} results.*`);
	}
	return lines.join("\n");
}

function abilityModifier(score: number): string {
	const mod = Math.floor((score - 10) / 2);
	return mod >= 0 ? `+${mod}` : `${mod}`;
}

// ── lookupSpell ─────────────────────────────────────────────────────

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

// ── lookupMonster ───────────────────────────────────────────────────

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

// ── lookupClass ─────────────────────────────────────────────────────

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

// ── lookupRace ──────────────────────────────────────────────────────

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
			// Try as a subrace
			try {
				const subrace = await fetchApi<Race>(`/subraces/${index}`);
				return formatRace(subrace);
			} catch {
				return `Could not find race or subrace "${name}".`;
			}
		}
	},
});

// ── lookupBackground ────────────────────────────────────────────────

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

// ── lookupSubclass ──────────────────────────────────────────────────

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
			// Try listing all subclasses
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

// ── lookupEquipment ─────────────────────────────────────────────────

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
				// Maybe it's a magic item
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

		// No params — list categories
		const cats = await fetchApi<APIListResponse>("/equipment-categories");
		return `## Equipment Categories\n${formatList(cats.results, cats.count)}`;
	},
});

// ── lookupRule ───────────────────────────────────────────────────────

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

		// Auto-resolve: try each category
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

// ── lookupFeature ───────────────────────────────────────────────────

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
				if (endpoint === "feats") return formatFeat(data as Feat);
				if (endpoint === "traits") return formatTrait(data as Trait);
				if (endpoint === "proficiencies") return formatProficiency(data as Proficiency);
				return formatFeature(data as Feature);
			} catch {
				return `Could not find "${name}" in ${type}s.`;
			}
		}

		// Auto-resolve
		for (const ep of FEATURE_ENDPOINTS) {
			try {
				const data = await fetchApi<Feature | Feat | Trait | Proficiency>(`/${ep}/${index}`);
				if (ep === "feats") return formatFeat(data as Feat);
				if (ep === "traits") return formatTrait(data as Trait);
				if (ep === "proficiencies") return formatProficiency(data as Proficiency);
				return formatFeature(data as Feature);
			} catch {
				continue;
			}
		}

		return `Could not find "${name}". Try specifying a type (feature, feat, trait, proficiency).`;
	},
});
