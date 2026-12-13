import { defineConfig } from "vite";
import fs from "node:fs";
import path from "node:path";

// Solo sviluppo: la pagina di revisione può salvare uno scatto della scena come poster (public/img/<nome>.jpg).
const saveShot = {
  name: "save-shot",
  apply: "serve",
  configureServer(server) {
    server.middlewares.use("/__save", (req, res) => {
      const name = (new URL(req.url, "http://x").searchParams.get("name") || "shot").replace(/[^a-z0-9_-]/gi, "");
      const chunks = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", () => {
        const b64 = Buffer.concat(chunks).toString().split(",")[1] || "";
        const out = path.resolve("public/img", name + ".jpg");
        fs.mkdirSync(path.dirname(out), { recursive: true });
        fs.writeFileSync(out, Buffer.from(b64, "base64"));
        res.end("ok " + out);
      });
    });
  },
};

export default defineConfig({ plugins: [saveShot], server: { host: "127.0.0.1" } });
