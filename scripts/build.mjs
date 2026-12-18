import { publicFacts } from "../src/policy.js";
import { buildVercelProject } from "webmesh-inspector/build";
import { build } from "esbuild";
import { mkdir, writeFile, cp, copyFile } from "node:fs/promises";
import { artifacts, brands, names } from "./networks.mjs";

export const roles = Object.keys(brands);
export function origins(local) {
  return Object.fromEntries(
    roles.map((role, i) => [
      role,
      local
        ? "http://localhost:" + (4310 + i)
        : process.env[role.toUpperCase() + "_ORIGIN"] ||
          "https://waymesh-" + role + ".vercel.app",
    ]),
  );
}
export async function compile(local = false) {
  const sites = origins(local);
  await Promise.all(
    roles.map(async (role) => {
      const root = (local ? ".tmp/local/" : "dist/") + role,
        dir = root + "/public";
      if (role === "inspector") return buildVercelProject(root, sites);
      await mkdir(dir, { recursive: true });
      await cp("public", dir, { recursive: true });
      await copyFile("THIRD_PARTY.md", dir + "/licenses.txt");
      if (names[role]) {
        await cp("vendor/runtime", dir + "/runtime", {
          recursive: true,
          filter: (p) => !p.endsWith("agent-runner.bundle.js"),
        });
        await copyFile("src/site-actions.js", dir + "/site-actions.js");
        for (const [file, value] of Object.entries(artifacts(role, sites)))
          await writeFile(dir + "/" + file, JSON.stringify(value, null, 2));
      }
      const conf = { role, sites, brand: brands[role] };
      await build({
        entryPoints: ["src/main.tsx"],
        outfile: dir + "/runtime.js",
        bundle: true,
        format: "esm",
        external: ["/danang.webp"],
        target: "es2022",
        define: {
          __APP__: JSON.stringify(conf),
          "process.env.NODE_ENV": '"production"',
        },
        minify: !local,
        loader: { ".woff2": "file", ".woff": "file" },
        legalComments: "eof",
      });
      await writeFile(
        dir + "/index.html",
        `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${brands[role]} · Waymesh</title><meta name="description" content="Recover from a flight cancellation with browser agents and one final approval.">
<link rel="icon" href="/logo.svg"><link rel="stylesheet" href="/runtime.css">
${names[role] ? '<link rel="agent-manifest" href="/agent-manifest.json">' : ""}
</head><body><div id="root"></div><script type="module" src="/runtime.js"></script></body></html>`,
      );
      const provider = role === "air" || role === "stay";
      if (provider) {
        // Isolate public policy reads from the itinerary and from any logged-in page.
        await writeFile(
          dir + "/policy-bridge.html",
          '<!doctype html><html lang="en"><meta charset="utf-8"><title>Public travel policy</title><body><script type="module" src="/policy-bridge.js"></script></body></html>',
        );
        const policy = {
          demo: true,
          provider: brands[role],
          facts: publicFacts(role === "air"),
        };
        await writeFile(
          dir + "/policy-bridge.js",
          "window.policyReader=" +
            JSON.stringify(sites.hub) +
            ";window.waymeshState=()=>(" +
            JSON.stringify(policy) +
            ");import('/runtime/action-bridge.js');",
        );

        await build({
          stdin: {
            contents: `import {handler} from "./server/actions.mjs"; export default handler("${role}",${JSON.stringify(sites)},process.env.WAYMESH_SIGNING_KEY)`,
            resolveDir: process.cwd(),
          },
          platform: "node",
          target: "node22",
          bundle: true,
          format: "esm",
          banner: {
            js: "import {createRequire} from 'node:module';const require=createRequire(import.meta.url);",
          },
          outfile: root + "/api/actions.mjs",
        });
      }
      const headers = {
        "Referrer-Policy": "no-referrer",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy":
          "frame-src " +
          (role === "hub" ? sites.air + " " + sites.stay : "'none'") +
          "; default-src 'self'; script-src 'self'; connect-src 'self' https: http://localhost:* http://127.0.0.1:*; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      };
      await writeFile(
        root + "/vercel.json",
        JSON.stringify({
          outputDirectory: "public",
          headers: [
            {
              source: "/(.*)",
              headers: Object.entries(headers).map(([key, value]) => ({
                key,
                value,
              })),
            },
            ...(provider
              ? [
                  {
                    source: "/policy-bridge.html",
                    headers: [
                      {
                        key: "Content-Security-Policy",
                        value:
                          "default-src 'self'; frame-ancestors " +
                          sites.hub +
                          "; object-src 'none'; base-uri 'none'; form-action 'none'",
                      },
                    ],
                  },
                ]
              : []),
            {
              source: "/(.*).json",
              headers: [
                { key: "Access-Control-Allow-Origin", value: "*" },
                { key: "Cache-Control", value: "no-cache" },
              ],
            },
          ],
          rewrites: names[role]
            ? [{ source: "/" + names[role], destination: "/index.html" }]
            : [],
        }),
      );
      await writeFile(
        root + "/.vercelignore",
        ".env*\n*.log\npublic/runtime/generated/agent-runner.bundle.js\n",
      );
    }),
  );
}
if (process.argv[1]?.endsWith("build.mjs")) await compile();
