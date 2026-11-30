// Instruções da skill servidas pelo conector (pasta /instrucoes do repositório).
// A skill instalada em cada conta é só um carregador fixo: o texto do processo vale para todos
// assim que o conector é publicado, sem reinstalar skill e sem reconectar o conector.
// Os .md são empacotados em instrucoes-dados.ts por scripts/gerar-instrucoes.mjs (roda antes do deploy).
import { TEXTOS } from "./instrucoes-dados.ts";

export async function listarTopicos(): Promise<string[]> {
  return Object.keys(TEXTOS).filter((t) => t !== "processo").sort();
}

/** Sem tópico (ou "processo"): o processo completo. "indice": lista os tópicos. Outro: a referência. */
export async function lerInstrucao(topico?: string) {
  const t = (topico ?? "processo").trim().toLowerCase();
  if (t === "indice") return { topicos: ["processo", ...(await listarTopicos())] };
  if (!/^[a-z0-9-]+$/.test(t)) throw new Error("Tópico inválido. Use skill_instrucoes com topico='indice' para ver os disponíveis.");
  const texto = Object.hasOwn(TEXTOS, t) ? TEXTOS[t] : undefined;
  if (texto === undefined) throw new Error(`Tópico '${t}' não existe. Disponíveis: processo, ${(await listarTopicos()).join(", ")}.`);
  return { topico: t, texto };
}
