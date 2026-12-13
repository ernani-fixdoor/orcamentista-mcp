// Tabela de preços FixDoor (Supabase, public.precos_*) + cálculo de ICMS. Por enquanto só CLIENTE FINAL.
import { calcular, comIcms, descreverCenario, liquidoDoFixo, origemImportada, ORIGENS, precoLiquido, type Cenario } from "./icms.ts";
import { numOuNull, rpc } from "./supabase.ts";

export interface ItemTabela {
  id: number;
  codigo: string | null;
  codigo_produto_omie: number | null;
  descricao: string;
  unidade: string | null;
  linha: string;
  grupo: string;
  custo: number | null;
  peso: number | null;
  origem: string | null;
  observacao: string | null;
  revisar: boolean;
  notas_revisao: string | null;
}

function normalizar(r: any): ItemTabela {
  return { ...r, custo: numOuNull(r.custo), peso: numOuNull(r.peso), codigo_produto_omie: numOuNull(r.codigo_produto_omie), origem: r.origem === "" ? null : r.origem };
}

/** CMV do cliente final (precos_parametros.chave = "cmv"). */
export async function cmvFinal(): Promise<number> {
  const v = Number(await rpc("orc_cmv"));
  if (!(v > 0)) throw new Error("CMV do cliente final não encontrado em precos_parametros (chave 'cmv').");
  return v;
}

/** Acréscimo sobre o preço líquido dos itens importados (precos_parametros.chave = "acrescimo_importados"; 0,2 = +20%). Editável na Gestão da Tabela de Preços. */
export async function acrescimoImportados(): Promise<number> {
  const v = Number(await rpc("orc_acrescimo_importados"));
  if (!(v >= 0)) throw new Error("Acréscimo de importados não encontrado em precos_parametros (chave 'acrescimo_importados').");
  return v;
}

/** Preço do item pelo Nexus: líquido do cliente final (fórmula com as condições) e, se o item tiver, o preço fixo COM ICMS. */
export interface PrecoNexus { liquido: number | null; fixo: number | null }

/**
 * Preço líquido do cliente final calculado pelo próprio Nexus (public.orc_preco_nexus → nexus.preco_liquido), que aplica TODAS as
 * condições comerciais ativas e vigentes (importados, reforma tributária e quaisquer outras), e o preço fixo do item, quando houver
 * (decisão de 12/12/2026: o fixo JÁ INCLUI o ICMS, é o preço final em qualquer cenário; o líquido sai dele pela alíquota).
 * Se a função não existir ou falhar, devolve mapa vazio e o cálculo cai na fórmula antiga (custo × peso ÷ CMV, com o acréscimo de importados).
 */
export async function precosNexus(ids: number[]): Promise<Map<number, PrecoNexus>> {
  const mapa = new Map<number, PrecoNexus>();
  if (!ids.length) return mapa;
  try {
    const rows = await rpc<{ id: number; preco_liquido: number | null; preco_fixo?: number | null }[]>("orc_preco_nexus", { p_ids: ids });
    for (const r of rows ?? []) {
      const liquido = numOuNull(r.preco_liquido), fixo = numOuNull(r.preco_fixo);
      if (liquido != null || fixo != null) mapa.set(Number(r.id), { liquido, fixo });
    }
  } catch {
    /* sem o preço do Nexus: usa a fórmula antiga */
  }
  return mapa;
}

/** Alerta do item com preço fixo (o vendedor precisa saber que o valor com ICMS não muda com o cenário). */
const alertaFixo = (fixo: number) =>
  `PREÇO FIXO no Nexus: R$ ${fixo.toFixed(2).replace(".", ",")} COM ICMS, igual em qualquer UF, contribuinte ou destinação. Use calcular_precos: o unitário com ICMS é o fixo e o líquido sai dele pela alíquota. Não aplique ICMS sobre o fixo.`;

/** Alertas que a skill deve mostrar e confirmar com a pessoa antes de usar o item. */
export function alertasDoItem(p: ItemTabela, fixo = false): string[] {
  const a: string[] = [];
  if (p.codigo_produto_omie == null) a.push("SEM código do produto no Omie: não dá para lançar no orçamento sem identificar/cadastrar o produto.");
  if (p.revisar) a.push(`Item marcado para REVISAR na tabela${p.notas_revisao ? `: ${p.notas_revisao}` : ""}. Confirme o preço.`);
  if ((p.custo == null || p.peso == null) && !fixo) a.push("Sem custo ou peso: preço não calculável pela tabela. Peça o valor.");
  if (p.origem == null) a.push("Origem da mercadoria desconhecida (nacional x importado). Confira no cadastro do produto no Omie; o ICMS pode ser 4% se importado.");
  return a;
}

export async function buscarItens(o: { texto?: string; codigo?: string; ids?: number[]; grupo?: string; limite?: number }) {
  const rows = await rpc<any[]>("orc_itens", {
    p_texto: o.texto || null, p_codigo: o.codigo || null, p_grupo: o.grupo || null,
    p_ids: o.ids?.length ? o.ids.map(Number) : null, p_limite: o.limite ?? 20,
  });
  const [cmv, acrescimo, nexus] = await Promise.all([cmvFinal(), acrescimoImportados(), precosNexus(rows.map((r) => Number(r.id)))]);
  return {
    cmv_cliente_final: cmv,
    acrescimo_importados: acrescimo,
    itens: rows.map(normalizar).map((p) => {
      const importado = p.origem == null ? null : origemImportada(p.origem);
      const nx = nexus.get(p.id);
      if (nx?.fixo != null) {
        // Preço fixo: o líquido depende da alíquota do cliente, então só sai em calcular_precos.
        return {
          ...p, origem_descricao: p.origem != null ? ORIGENS[p.origem] ?? p.origem : null, importado,
          preco_liquido_sem_icms: null, preco_fixo_com_icms: nx.fixo, preco_fonte: "fixo", acrescimo_aplicado: 0,
          alertas: [alertaFixo(nx.fixo), ...alertasDoItem(p, true)],
        };
      }
      return {
        ...p,
        origem_descricao: p.origem != null ? ORIGENS[p.origem] ?? p.origem : null,
        importado,
        // preço do Nexus (todas as condições ativas); sem ele, fórmula antiga. Sem origem, o preço é o de nacional (veja o alerta)
        preco_liquido_sem_icms: nx?.liquido ?? precoLiquido(p.custo, p.peso, cmv, importado ? acrescimo : 0),
        preco_fonte: nx?.liquido != null ? "nexus" : "formula",
        acrescimo_aplicado: importado ? acrescimo : 0,
        alertas: alertasDoItem(p),
      };
    }),
  };
}

export interface PedidoItem { id?: number; codigo?: string; quantidade: number; importado?: boolean }

export async function calcularPrecos(cenario: Cenario, itens: PedidoItem[]) {
  const [cmv, acrescimo] = await Promise.all([cmvFinal(), acrescimoImportados()]);
  const ids = itens.filter((i) => i.id != null).map((i) => Number(i.id));
  const porId = new Map<number, ItemTabela>();
  if (ids.length) {
    const rows = await rpc<any[]>("orc_itens", { p_ids: ids, p_limite: 200 });
    for (const r of rows) porId.set(Number(r.id), normalizar(r));
  }
  const linhas = [];
  for (const i of itens) {
    let p: ItemTabela | undefined = i.id != null ? porId.get(Number(i.id)) : undefined;
    if (!p && i.codigo) {
      const r = await rpc<any[]>("orc_itens", { p_codigo: i.codigo, p_limite: 2 });
      if (r.length > 1) {
        linhas.push({ pedido: i, erro: `Código ${i.codigo} tem mais de uma linha na tabela (ex.: nacional x importado). Informe o id.` });
        continue;
      }
      p = r[0] ? normalizar(r[0]) : undefined;
    }
    if (!p) { linhas.push({ pedido: i, erro: "Item não encontrado na tabela de preços." }); continue; }
    const importado = i.importado ?? (p.origem == null ? false : origemImportada(p.origem));
    const calc = calcular(cenario, importado);
    const acrescimoItem = importado ? acrescimo : 0;
    // O preço do Nexus vale quando o item é tratado como a origem dele manda; se a pessoa forçou outro tratamento
    // (importado informado diferente da origem), usa a fórmula antiga e avisa.
    const importadoPelaOrigem = p.origem == null ? false : origemImportada(p.origem);
    const nxItem = (await precosNexus([p.id])).get(p.id);
    // Preço fixo (com ICMS): vale em qualquer cenário; o líquido sai dele pela alíquota que a FixDoor embute.
    if (nxItem?.fixo != null) {
      const unitFixo = nxItem.fixo;
      linhas.push({
        id: p.id, codigo: p.codigo, codigo_produto_omie: p.codigo_produto_omie, descricao: p.descricao, unidade: p.unidade,
        quantidade: i.quantidade, origem: p.origem, importado,
        preco_liquido_sem_icms: liquidoDoFixo(unitFixo, calc.aliqFixDoor), preco_fixo_com_icms: unitFixo, preco_fonte: "fixo", acrescimo_aplicado: 0,
        aliquota_icms_embutida: calc.aliqFixDoor, aliquota_icms_nf: calc.aliqNF, difal: calc.difal, difal_por: calc.difalPor,
        valor_unitario: unitFixo, valor_total: Math.round(unitFixo * i.quantidade * 100) / 100,
        alertas: [alertaFixo(unitFixo), ...alertasDoItem(p, true)],
      });
      continue;
    }
    const nx = nxItem?.liquido ?? null;
    const usaNexus = nx != null && importado === importadoPelaOrigem;
    const liquido = usaNexus ? (nx as number) : precoLiquido(p.custo, p.peso, cmv, acrescimoItem);
    const unit = comIcms(liquido, calc.aliqFixDoor);
    const alertas = alertasDoItem(p);
    if (!usaNexus) alertas.push("Preço calculado pela fórmula antiga (sem as condições comerciais do Nexus): o Nexus não devolveu preço ou o tratamento importado/nacional foi forçado. Confira.");
    if (i.importado == null && p.origem == null) {
      const alt = comIcms(precoLiquido(p.custo, p.peso, cmv, acrescimo), calcular(cenario, true).aliqFixDoor);
      alertas.push(`Calculado como NACIONAL. Se for importado, o unitário seria ${alt}.`);
    }
    linhas.push({
      id: p.id, codigo: p.codigo, codigo_produto_omie: p.codigo_produto_omie, descricao: p.descricao, unidade: p.unidade,
      quantidade: i.quantidade, origem: p.origem, importado,
      preco_liquido_sem_icms: liquido, preco_fonte: usaNexus ? "nexus" : "formula", acrescimo_aplicado: acrescimoItem, aliquota_icms_embutida: calc.aliqFixDoor, aliquota_icms_nf: calc.aliqNF,
      difal: calc.difal, difal_por: calc.difalPor,
      valor_unitario: unit, valor_total: unit == null ? null : Math.round(unit * i.quantidade * 100) / 100,
      alertas,
    });
  }
  const total = linhas.reduce((s, l: any) => s + (l.valor_total ?? 0), 0);
  return { cenario: { ...cenario, ...descreverCenario(cenario) }, cmv_cliente_final: cmv, acrescimo_importados: acrescimo, itens: linhas, total: Math.round(total * 100) / 100 };
}

/** Para itens precificados à mão (portas, mão de obra FixDoor...): aplica o ICMS do cenário a um valor líquido. */
export function aplicarIcms(cenario: Cenario, valorLiquido: number, importado: boolean) {
  const calc = calcular(cenario, importado);
  return { cenario: { ...cenario, ...descreverCenario(cenario) }, ...calc, valor_liquido: valorLiquido, valor_com_icms: comIcms(valorLiquido, calc.aliqFixDoor) };
}
