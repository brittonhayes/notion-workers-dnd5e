const BASE_URL = "https://www.dnd5eapi.co/api/2014";

export interface APIReference {
	index: string;
	name: string;
	url: string;
}

export interface APIListResponse {
	count: number;
	results: APIReference[];
}

export async function fetchApi<T>(path: string): Promise<T> {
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

export function toIndex(name: string): string {
	return name
		.toLowerCase()
		.replace(/['']/g, "")
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-|-$/g, "");
}

export function formatList(items: APIReference[], total: number): string {
	const MAX = 25;
	const shown = items.slice(0, MAX);
	const lines = shown.map((i) => `- ${i.name}`);
	if (total > MAX) {
		lines.push(`\n*Showing ${MAX} of ${total} results.*`);
	}
	return lines.join("\n");
}

export function abilityModifier(score: number): string {
	const mod = Math.floor((score - 10) / 2);
	return mod >= 0 ? `+${mod}` : `${mod}`;
}
