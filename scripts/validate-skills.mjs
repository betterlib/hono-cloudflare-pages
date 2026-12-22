// Validates the user-facing skills in skills/: a SKILL.md whose frontmatter
// has a name (lowercase and hyphens, at most 64 characters) matching the
// directory and a description of at most 1024 characters, and a body with
// "When to use" and "Instructions" sections.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const SKILLS_DIR = "skills";
const errors = [];

function frontmatter(source) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(source);
  if (!match) return undefined;
  const fields = {};
  for (const line of match[1].split(/\r?\n/)) {
    const field = /^([a-z-]+):\s*(.*)$/.exec(line);
    if (field) fields[field[1]] = field[2].trim();
  }
  return fields;
}

const directories = readdirSync(SKILLS_DIR, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);
const names = new Set();

for (const directory of directories) {
  const file = join(SKILLS_DIR, directory, "SKILL.md");
  if (!existsSync(file)) {
    errors.push(`${directory}: SKILL.md is missing`);
    continue;
  }
  const source = readFileSync(file, "utf-8");
  const fields = frontmatter(source);
  if (!fields) {
    errors.push(`${file}: frontmatter is missing`);
    continue;
  }
  if (fields.name !== directory) {
    errors.push(
      `${file}: name "${fields.name}" must match the directory "${directory}"`
    );
  }
  if (
    !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(fields.name ?? "") ||
    fields.name.length > 64
  ) {
    errors.push(
      `${file}: name must be lowercase words joined by hyphens, at most 64 characters`
    );
  }
  if (!fields.description) errors.push(`${file}: description is missing`);
  else if (fields.description.length > 1024) {
    errors.push(`${file}: description is longer than 1024 characters`);
  }
  for (const heading of ["## When to use", "## Instructions"]) {
    if (!source.includes(`\n${heading}\n`))
      errors.push(`${file}: the "${heading}" section is missing`);
  }
  if (names.has(fields.name))
    errors.push(`${file}: duplicate name "${fields.name}"`);
  names.add(fields.name);
}

if (errors.length > 0) {
  for (const error of errors) console.error(error);
  process.exit(1);
}
console.log(`skills ok: ${[...names].join(", ")}`);
