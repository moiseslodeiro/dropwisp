import { readdir, readFile, writeFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import path from "node:path";

const root = process.cwd();
const assetsDir = path.join(root, "dist", "assets");
const reportPath = path.join(root, "..", "docs", "frontend-bundle-size.md");

async function main() {
  const files = await readdir(assetsDir);
  const assetFiles = files.filter((file) => /\.(js|css)$/.test(file));

  let totalRaw = 0;
  let totalGzip = 0;
  const rows = [];

  for (const file of assetFiles) {
    const fullPath = path.join(assetsDir, file);
    const data = await readFile(fullPath);
    const gz = gzipSync(data);
    totalRaw += data.length;
    totalGzip += gz.length;
    rows.push({ file, raw: data.length, gzip: gz.length });
  }

  const report = [
    "# Frontend Bundle Size",
    "",
    `Generated: ${new Date().toISOString()}`,
    "",
    "| File | Raw bytes | Gzip bytes |",
    "| --- | ---: | ---: |",
    ...rows.map((row) => `| ${row.file} | ${row.raw} | ${row.gzip} |`),
    `| **Total** | **${totalRaw}** | **${totalGzip}** |`,
    "",
    "Target guidance: keep initial payload under 150000 gzip bytes."
  ].join("\n");

  await writeFile(reportPath, report, "utf8");
  console.log(report);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
