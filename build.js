// Build: compiles src/app.jsx (JSX -> plain JS) and inlines it into
// src/index.template.html, writing index.html.
//
//   npm install esbuild      (once)
//   node build.mjs
//
import { transformSync } from "esbuild";
import fs from "node:fs";

const template = fs.readFileSync("src/index.template.html", "utf8");
const source = fs.readFileSync("src/app.jsx", "utf8");

const { code } = transformSync(source, {
  loader: "jsx",
  jsx: "transform",          // React.createElement — React is a global from the CDN
  target: "es2019",
  minify: false,
});

// A literal "</script" inside the code would end the inline <script> early.
const safe = code.replace(/<\/script/gi, "<\\/script");
if (!template.includes("/*__APP__*/")) throw new Error("Placeholder missing from template");
fs.writeFileSync("index.html", template.replace("/*__APP__*/", () => safe));
console.log(`Built index.html (${(fs.statSync("index.html").size / 1024).toFixed(0)} KB)`);
