# D&D 5e Notion Worker

A [Notion worker](https://developers.notion.com/docs/workers) that gives your Notion agents access to the D&D 5th Edition SRD. Ask your agent about spells, monsters, classes, equipment, rules, and more — powered by the [D&D 5e API](https://www.dnd5eapi.co).

<img src=".github/fivey-bits-compressed.gif" alt="Fivey Bits Demo — a D&D librarian agent in Notion" width="500">

## Tools

| Tool | Description | Example queries |
|------|-------------|-----------------|
| **lookupSpell** | Search spells by name, level, or school of magic | "fireball", all cantrips, evocation spells |
| **lookupMonster** | Get full monster stat blocks by name or challenge rating | "adult-red-dragon", all CR 1 monsters |
| **lookupClass** | Class details, features, spells, and multiclassing info | "wizard" at level 3, "fighter" multiclassing |
| **lookupRace** | Race and subrace traits, ability bonuses, and proficiencies | "elf", "high-elf" |
| **lookupBackground** | Background proficiencies, equipment, and roleplay traits | "acolyte", browse all backgrounds |
| **lookupSubclass** | Subclass descriptions and level-by-level progression | "evocation", "champion" |
| **lookupEquipment** | Mundane gear and magic items with stats and pricing | "longsword", "bag-of-holding" |
| **lookupRule** | Conditions, skills, ability scores, damage types, and more | "stunned", "athletics" |
| **lookupFeature** | Class features, feats, racial traits, and proficiencies | "action-surge-1-use", "grappler" |

## Getting started

Requires **Node >= 22** and the [`ntn` CLI](https://developers.notion.com/docs/workers).

```sh
npm i -g ntn
npm install
ntn login
```

Type-check with `npm run check`. Run a tool locally:

```sh
ntn workers exec lookupSpell --local -d '{"name": "fireball", "level": null, "school": null}'
```

Run all tools with `bash test.sh`. Deploy with `ntn workers deploy`, then attach the worker to a Notion agent in your workspace.

## Project structure

```
src/
  index.ts          # Worker entry point, registers all tools
  api.ts            # D&D 5e API client and helpers
  tools/            # One file per tool (spell.ts, monster.ts, class.ts, etc.)
```

## Credits

[D&D 5e API](https://www.dnd5eapi.co) by [5e-bits](https://github.com/5e-bits) | Built with the [Notion Workers SDK](https://developers.notion.com/docs/workers) | [MIT](LICENSE)
