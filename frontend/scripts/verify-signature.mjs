import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");

const requiredAssets = [
  path.join(frontendRoot, "src", "assets", "signatures", "myphotosign_292447_w.png"),
  path.join(frontendRoot, "src", "assets", "signatures", "myphotosign_292447_b.png"),
  path.join(frontendRoot, "public", "signatures", "myphotosign_292447_w.png"),
  path.join(frontendRoot, "public", "signatures", "myphotosign_292447_b.png"),
];

for (const assetPath of requiredAssets) {
  if (!fs.existsSync(assetPath)) {
    console.error(`[Signature Check] Missing required signature asset: ${assetPath}`);
    process.exit(1);
  }
  const stats = fs.statSync(assetPath);
  if (!stats.isFile() || stats.size === 0) {
    console.error(`[Signature Check] Signature asset is empty or invalid: ${assetPath}`);
    process.exit(1);
  }
}

console.log("[Signature Check] Verified all signature assets exist and are non-empty.");
