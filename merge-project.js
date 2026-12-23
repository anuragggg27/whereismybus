// merge-project.js
// Run from your project root (the folder that has index.html):
//     node merge-project.js
// It merges all text/source files into project-bundle.txt (split into parts if large).

const fs = require("fs");
const path = require("path");

const ROOT = process.cwd();
const OUT_PREFIX = "project-bundle";
const MAX_PART_BYTES = 1_000_000; // ~1 MB per output file

// Folders and files to skip
const SKIP_DIRS = new Set(["node_modules", ".git", ".vercel", "dist", "build", ".next"]);
const SKIP_FILES = new Set(["package-lock.json", "merge-project.js"]);
const SKIP_PATTERNS = [
  /^\.env/i,                 // secrets
  /serviceaccount.*\.json$/i, // Firebase private keys
  /private.*key/i,
  /^project-bundle/i,        // our own output
];

// Only include text-like files
const TEXT_EXT = new Set([
  ".html", ".htm", ".css", ".js", ".mjs", ".cjs", ".json", ".md", ".txt",
  ".svg", ".ts", ".tsx", ".jsx", ".yml", ".yaml", ".xml", ".gitignore", ".rules", ".env.example",
]);

const files = [];
const skipped = [];

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(ROOT, full).split(path.sep).join("/");
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      walk(full);
    } else {
      if (SKIP_FILES.has(entry.name) || SKIP_PATTERNS.some((p) => p.test(entry.name))) {
        skipped.push(rel + "  (skipped: excluded/secret)");
        continue;
      }
      const ext = path.extname(entry.name).toLowerCase();
      const isText = TEXT_EXT.has(ext) || entry.name === ".gitignore";
      if (!isText) {
        skipped.push(rel + "  (skipped: not a text file)");
        continue;
      }
      files.push({ rel, full });
    }
  }
}

walk(ROOT);
files.sort((a, b) => a.rel.localeCompare(b.rel));

// Build the output
const header =
  "PROJECT BUNDLE\n" +
  "Files included (" + files.length + "):\n" +
  files.map((f) => "  - " + f.rel).join("\n") +
  "\n\nEach file below starts with '===== FILE: <path> =====' and ends with '===== END FILE ====='.\n\n";

const chunks = [header];
for (const f of files) {
  let content;
  try {
    content = fs.readFileSync(f.full, "utf8");
  } catch (e) {
    skipped.push(f.rel + "  (could not read)");
    continue;
  }
  chunks.push(`===== FILE: ${f.rel} =====\n${content}\n===== END FILE =====\n\n`);
}

// Split into parts if needed
const parts = [];
let current = "";
for (const c of chunks) {
  if (current.length + c.length > MAX_PART_BYTES && current.length > 0) {
    parts.push(current);
    current = "";
  }
  current += c;
}
if (current) parts.push(current);

// Remove old output
for (const f of fs.readdirSync(ROOT)) {
  if (/^project-bundle.*\.txt$/i.test(f)) fs.unlinkSync(path.join(ROOT, f));
}

if (parts.length === 1) {
  fs.writeFileSync(path.join(ROOT, OUT_PREFIX + ".txt"), parts[0]);
  console.log("Created project-bundle.txt");
} else {
  parts.forEach((p, i) => {
    const name = `${OUT_PREFIX}-part${i + 1}.txt`;
    fs.writeFileSync(path.join(ROOT, name), p);
    console.log("Created " + name);
  });
}

console.log(`\nIncluded ${files.length} files in ${parts.length} output file(s).`);
if (skipped.length) {
  console.log("\nSkipped:");
  skipped.forEach((s) => console.log("  " + s));
}
