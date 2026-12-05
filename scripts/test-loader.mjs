import { existsSync, statSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join } from "node:path";

const root = process.cwd();
const stub = (code) => ({ url: "data:text/javascript," + encodeURIComponent(code), shortCircuit: true });
const STUBS = {
  "server-only": "",
  "next/cache": "export const revalidatePath = () => {};",
  "next/server": "export const after = () => {};",
  "next/navigation": "export const redirect = (u) => { throw new Error('NEXT_REDIRECT:' + u); }; export const notFound = () => { throw new Error('NEXT_NOT_FOUND'); };",
  react: "export const cache = (f) => f;",
  "@supabase/supabase-js": "export const createClient = () => globalThis.__fakeDb;",
};

const isFile = (p) => existsSync(p) && statSync(p).isFile();
function withExt(path) {
  for (const p of [path, path + ".ts", join(path, "index.ts")]) if (isFile(p)) return pathToFileURL(p).href;
  return null;
}

export async function resolve(spec, ctx, next) {
  if (spec in STUBS) return stub(STUBS[spec]);
  if (spec.startsWith("@/")) {
    const url = withExt(join(root, spec.slice(2)));
    if (url) return { url, shortCircuit: true };
  }
  if ((spec.startsWith("./") || spec.startsWith("../")) && ctx.parentURL?.startsWith("file:")) {
    const url = withExt(join(fileURLToPath(new URL(".", ctx.parentURL)), spec));
    if (url) return { url, shortCircuit: true };
  }
  return next(spec, ctx);
}
