// Empacota os textos de instrucoes/ (processo.md e referencias/*.md) num módulo TypeScript,
// porque o Worker da Cloudflare não lê arquivos do disco. Roda sozinho antes de dev, deploy, typecheck e test.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const raiz = path.join(import.meta.dirname, "..", "instrucoes");
const textos = { processo: readFileSync(path.join(raiz, "processo.md"), "utf8") };
for (const nome of readdirSync(path.join(raiz, "referencias")).filter((n) => n.endsWith(".md")).sort())
  textos[nome.replace(/\.md$/, "")] = readFileSync(path.join(raiz, "referencias", nome), "utf8");

const saida = path.join(import.meta.dirname, "..", "src", "lib", "instrucoes-dados.ts");
writeFileSync(saida, `// GERADO por scripts/gerar-instrucoes.mjs a partir de instrucoes/. Não edite: edite os .md.\nexport const TEXTOS: Record<string, string> = ${JSON.stringify(textos, null, 1)};\n`);
console.log(`instrucoes: ${Object.keys(textos).length} textos -> src/lib/instrucoes-dados.ts`);
