import * as esbuild from "esbuild";
import { compile } from "tailwindcss";
import { readFile, writeFile, mkdir, readdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const serve = process.argv.includes("--serve");

async function sources(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const all = await Promise.all(entries.map(e => e.isDirectory() ? sources(join(dir, e.name)) : [join(dir, e.name)]));
  return all.flat().filter(f => /\.tsx?$/.test(f));
}

async function css() {
  const compiler = await compile(await readFile("src/styles.css", "utf8"), {
    base: "src",
    loadStylesheet: async (id, base) => {
      const path = id === "tailwindcss" ? require.resolve("tailwindcss/index.css") : join(base, id);
      return { path, base: dirname(path), content: await readFile(path, "utf8") };
    }
  });
  const tokens = new Set();
  for (const f of await sources("src")) for (const t of (await readFile(f, "utf8")).split(/[\\s"'\\x60{}<>;=]+/)) tokens.add(t);
  return compiler.build([...tokens]);
}

const tailwind = {
  name: "tailwind",
  setup(build) {
    build.onEnd(async () => { await mkdir("dist", { recursive: true }); await writeFile("dist/styles.css", await css()); });
  }
};

await mkdir("dist", { recursive: true });
await writeFile("dist/index.html", await readFile("index.html", "utf8"));
const options = {
  entryPoints: ["src/main.tsx"], bundle: true, outfile: "dist/app.js", format: "iife", jsx: "automatic",
  minify: !serve, sourcemap: serve, plugins: [tailwind],
  define: {
    "process.env.NODE_ENV": JSON.stringify(serve ? "development" : "production"),
    __API_URL__: JSON.stringify(process.env.CDP_API_URL ?? ""),
    __NEON_AUTH_URL__: JSON.stringify(process.env.CDP_NEON_AUTH_URL ?? ""),
    __APP_ENV__: JSON.stringify(serve ? "development" : "production")
  }
};
if (serve) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
  const { port } = await ctx.serve({ servedir: "dist", port: 5173 });
  console.log(`http://localhost:${port}`);
} else {
  await esbuild.build(options);
  const appHash = createHash("sha256").update(await readFile("dist/app.js")).digest("hex").slice(0, 12);
  const cssHash = createHash("sha256").update(await readFile("dist/styles.css")).digest("hex").slice(0, 12);
  const html = await readFile("dist/index.html", "utf8");
  if (!html.includes("app.js") || !html.includes("styles.css")) {
    throw new Error("Impossible de versionner les assets : index.html doit référencer app.js et styles.css.");
  }
  const versioned = html
    .replace(/((?:src|href)=["'][^"']*app\\.js)(?:\\?[^"']*)?(["'])/g, `$1?v=${appHash}$2`)
    .replace(/((?:src|href)=["'][^"']*styles\\.css)(?:\\?[^"']*)?(["'])/g, `$1?v=${cssHash}$2`);
  await writeFile("dist/index.html", versioned);
}
