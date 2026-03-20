# Repository Guidelines

## Project Structure & Module Organization
- `src/index.ts` defines the worker and all 9 tool capabilities.
- `test.sh` exercises each tool via `ntn workers exec --local`.
- Generated: `dist/` build output, `workers.json` CLI config.

## Worker & Capability API (SDK)
`@notionhq/workers` provides `Worker`, schema helpers, and builders; the `ntn` CLI powers worker management.

### Agent tool calls

```ts
import { Worker } from "@notionhq/workers";
import { j } from "@notionhq/workers/schema-builder";

const worker = new Worker();
export default worker;

worker.tool("sayHello", {
	title: "Say Hello",
	description: "Return a greeting",
	schema: j.object({
		name: j.string().describe("The name to greet"),
	}),
	execute: ({ name }, _context) => `Hello, ${name}`,
});
```

A worker with one or more tools is attachable to Notion agents. Each `tool` becomes a callable function for the agent:
- `title` and `description` are used both in the Notion UI as well as a helpful description to your agent.
- `schema` specifies what data the agent must supply. Use the schema builder (`@notionhq/workers/schema-builder`) instead of raw JSON Schema objects — it provides autocompletion, type inference, and guarantees compliance with model provider constraints (auto `required`, `additionalProperties: false`, etc.).
- The schema builder does **not** support `.optional()`. Use `.nullable()` for optional fields — callers pass `null` when the field is unused.

## Build, Test, and Development Commands
- Node >= 22 and npm >= 10.9.2 (see `package.json` engines).
- `npm run build`: compile TypeScript to `dist/`.
- `npm run check`: type-check only (no emit).
- `ntn login`: connect to a Notion workspace.
- `ntn workers deploy`: build and publish capabilities.
- `ntn workers exec <capability> -d '<json>'`: run a tool. Run after `deploy` or with `--local`.

## Debugging & Monitoring Runs
Use `ntn workers runs` to inspect run history and logs.

**List recent runs:**
```shell
ntn workers runs list
```

**Get logs for a specific run:**
```shell
ntn workers runs logs <runId>
```

**Get logs for the latest run (any capability):**
```shell
ntn workers runs list --plain | head -n1 | cut -f1 | xargs -I{} ntn workers runs logs {}
```

The `--plain` flag outputs tab-separated values without formatting, making it easy to pipe to other commands.

**Print out CLI configuration debug overview (Markdown):**
```shell
ntn debug
```

## Coding Style & Naming Conventions
- TypeScript with `strict` enabled; keep types explicit when shaping I/O.
- Use tabs for indentation; capability keys in lowerCamelCase.

## Testing Guidelines
- No test runner configured; validate with `npm run check` and end-to-end testing via `ntn workers exec`.
- `test.sh` exercises each tool with representative inputs using `--local`.

**Local execution** runs your worker code directly on your machine. Any `.env` file in the project root is automatically loaded, so secrets and config values are available via `process.env`.

**Remote execution** (without `--local`) runs against the deployed worker. Any required secrets must be pushed to the remote environment first using `ntn workers env push`.

## Commit & Pull Request Guidelines
- Messages typically use `feat(scope): ...`, `TASK-123: ...`, or version bumps.
- PRs should describe changes, list commands run, and update examples if behavior changes.
