import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { origins, compile, roles } from "./build.mjs";
import { names } from "./networks.mjs";
import { handler } from "../server/actions.mjs";
await compile(true);
const sites = origins(true),
  key = randomBytes(32);
for (const role of roles) {
  const api =
    role === "air" || role === "stay" ? handler(role, sites, key) : null;
  createServer(async (req, res) => {
    try {
      let file = new URL(req.url, sites[role]).pathname;
      if (file === "/api/actions" && api) {
        let body = "";
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 32000) throw Error();
        }
        req.body = body && JSON.parse(body);
        return await api(req, res);
      }
      if (file === "/" || file === "/" + names[role]) file = "/index.html";
      if (!/^\/[a-zA-Z0-9_.\-/]+$/.test(file) || file.includes(".."))
        throw Error();
      const content = await readFile(".tmp/local/" + role + "/public" + file);
      const types = {
        json: "application/json",
        svg: "image/svg+xml",
        js: "text/javascript",
        mjs: "text/javascript",
        html: "text/html",
        css: "text/css",
        woff2: "font/woff2",
        webp: "image/webp",
      };
      if (file.endsWith(".json"))
        res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader(
        "Content-Type",
        (types[file.split(".").pop()] || "text/plain") + "; charset=utf-8",
      );
      res.end(content);
    } catch {
      res.writeHead(404);
      res.end("Unavailable");
    }
  }).listen(Number(new URL(sites[role]).port), "localhost", () =>
    console.log(role, sites[role]),
  );
}
