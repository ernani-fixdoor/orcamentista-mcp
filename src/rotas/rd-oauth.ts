// Autorização OAuth da API v2 do RD Station (anexos).
// 1) Abra https://<conector>/<MCP_CHAVE>/rd-oauth  → redireciona para o login/consentimento do RD.
// 2) O RD volta para a "URL de callback" cadastrada no app do RD App Publisher com ?code=... → trocamos pelos tokens
//    e gravamos no Supabase. Só é preciso repetir se o refresh_token expirar (14 dias sem uso).
//
// Callback travado: o RD App Publisher não deixa editar a URL de callback depois de criado o app, e a cadastrada ainda
// aponta para a Vercel. Nesse caso, defina o segredo RD_REDIRECT_URI com a URL cadastrada, EXATAMENTE como aparece no
// App Publisher. O RD vai voltar para essa URL antiga (que não abre mais): copie o valor de "code" da barra de endereço
// e abra https://<conector>/<MCP_CHAVE>/rd-oauth?code=<código> em até alguns minutos (o código expira rápido).
import { autorizar, statusAutorizacao, urlAutorizacao } from "../lib/rdv2.ts";

const pagina = (titulo: string, texto: string, status = 200) =>
  new Response(
    `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${titulo}</title>` +
      `<body style="font-family:system-ui;max-width:560px;margin:48px auto;padding:0 16px;line-height:1.5"><h1>${titulo}</h1><p>${texto}</p></body></html>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } },
  );

// Só a chave de administração (MCP_CHAVE) chega aqui: quem confere é src/worker.ts.
export async function GET(req: Request, chave: string) {
  const url = new URL(req.url);
  // O redirect_uri precisa ser idêntico ao cadastrado no app do RD, tanto no pedido de autorização quanto na troca do código.
  const redirectUri = process.env.RD_REDIRECT_URI || `https://${url.host}/${chave}/rd-oauth`;

  const erro = url.searchParams.get("error");
  if (erro) return pagina("Autorização não concluída", `O RD Station respondeu: ${erro.replace(/[<>&"]/g, "")}.`, 400);

  const code = url.searchParams.get("code");
  if (!code) {
    if (url.searchParams.get("status") !== null) return Response.json(await statusAutorizacao());
    return Response.redirect(urlAutorizacao(redirectUri), 302);
  }
  try {
    await autorizar(code, redirectUri);
    return pagina("RD Station autorizado ✅", "O Orçamentista já pode anexar arquivos aos cards. Pode fechar esta página.");
  } catch (e) {
    return pagina("Falha na autorização", String((e as Error).message).replace(/[<>&"]/g, ""), 500);
  }
}
