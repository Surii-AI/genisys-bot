import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";

/**
 * Guard: the product a person sees is FIN Bot. The name they read comes from the tenant package's
 * `tenant.product_name` (`scripts/generate-app-config.ts`, read by every screen through
 * `appConfig.brand.productName`), and from the page shell and the installed app's manifest, which
 * have to say it themselves before that config runs.
 *
 * Not renamed with it: `tenant.id` and every address, installer and header that carries OpenBot,
 * which the repo, the releases and connected agents answer to.
 */
const REPO = join(import.meta.dir, "..");
const NAME = "FIN Bot";

test("every tenant package names the product FIN Bot and keeps its own id", () => {
  for (const package_ of ["examples/fintech", "examples/personal"]) {
    const brand = parse(
      readFileSync(join(REPO, package_, "brand.yaml"), "utf8"),
    ) as { tenant: { id: string; product_name: string } };
    expect({ package_, name: brand.tenant.product_name }).toEqual({
      package_,
      name: NAME,
    });
    // The id owns Bots, conversations and the deployment, so it outlives the name.
    expect({ package_, id: brand.tenant.id }).toEqual({
      package_,
      id: "openbot",
    });
  }
});

test("the page shell a tab, a link preview and a failed load show says FIN Bot", () => {
  const html = readFileSync(join(REPO, "app/index.html"), "utf8");
  expect(html).toContain(`<title>${NAME}</title>`);
  expect(html).toContain(`<meta property="og:site_name" content="${NAME}" />`);
  expect(html).toContain(`<meta property="og:title" content="${NAME}" />`);
  expect(html).toContain(`<h1>${NAME} couldn't load</h1>`);
});

test("an installed app's manifest is named FIN Bot, on its own address and on staging", () => {
  for (const file of ["manifest.webmanifest", "manifest-staging.webmanifest"]) {
    const manifest = JSON.parse(
      readFileSync(join(REPO, "app/public", file), "utf8"),
    ) as { name: string; short_name: string };
    expect({ file, name: manifest.name, short: manifest.short_name }).toEqual({
      file,
      name: NAME,
      short: NAME,
    });
  }
});
