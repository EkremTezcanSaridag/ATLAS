import fs from "fs";
import path from "path";
import { execSync } from "child_process";

const root = process.cwd();
const apiDir = path.join(root, "src", "app", "api");
const stashDir = path.join(root, ".api_stash_pages");
const nextDir = path.join(root, ".next");
const outDir = path.join(root, "out");

let stashed = false;

try {
  // Clean stale build cache so static export doesn't reference removed API routes
  if (fs.existsSync(nextDir)) {
    fs.rmSync(nextDir, { recursive: true, force: true });
  }
  if (fs.existsSync(outDir)) {
    fs.rmSync(outDir, { recursive: true, force: true });
  }

  // Temporarily stash server-only API routes for Next.js static export (GitHub Pages)
  if (fs.existsSync(apiDir)) {
    if (fs.existsSync(stashDir)) {
      fs.rmSync(stashDir, { recursive: true, force: true });
    }
    fs.renameSync(apiDir, stashDir);
    stashed = true;
  }

  execSync("npx next build", {
    stdio: "inherit",
    env: {
      ...process.env,
      GITHUB_PAGES: "true",
      NEXT_PUBLIC_STATIC_MODE: "true",
    },
  });

  // Prevent GitHub Pages Jekyll from ignoring _next/ static folder
  if (fs.existsSync(outDir)) {
    fs.writeFileSync(path.join(outDir, ".nojekyll"), "");
  }
  console.log("GitHub Pages statik çıktısı ./out klasörüne başarıyla üretildi.");
} finally {
  if (stashed && fs.existsSync(stashDir)) {
    fs.renameSync(stashDir, apiDir);
  }
}
