# D&D 5e Notion Worker

A Notion worker that gives your Notion agents access to the full D&D 5th Edition SRD. Ask your agent about spells, monsters, classes, equipment, and more — it calls the [D&D 5e API](https://www.dnd5eapi.co) under the hood and returns formatted results.

## What it does

The worker exposes a set of tools that cover the major categories of the D&D 5e SRD: character options, creatures, items, and rules. Each tool supports both direct lookups by name and browsing by category or filter.

All tools live in `src/index.ts` and are defined using the `@notionhq/workers` SDK.

## Setup

Requires Node >= 22 and the `ntn` CLI.

```sh
npm install
ntn login
```

## Development

Type-check:

```sh
npm run check
```

Run tools locally:

```sh
ntn workers exec <toolName> --local -d '<json>'
```

Run the full test suite:

```sh
bash test.sh
```

## Deploy

```sh
ntn workers deploy
```

After deploying, attach the worker to a Notion agent. The tools will appear in the agent's tool list.
