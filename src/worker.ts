// Conector MCP do Orçamentista (Cloudflare Worker). URL do conector: https://<conector>/<chave>/mcp
// - /<chave>/mcp       → servidor MCP (Streamable HTTP, sem sessão, respostas em JSON). Chave de pessoa ou MCP_CHAVE.
// - /<MCP_CHAVE>/saude, /mola, /rd-oauth → diagnóstico e autorização do RD v2 (só a chave de administração).
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { registrar } from "./ferramentas.ts";
import { autenticar } from "./lib/acesso.ts";
import * as saude from "./rotas/saude.ts";
import * as mola from "./rotas/mola.ts";
import * as rdOauth from "./rotas/rd-oauth.ts";

const naoEncontrado = () => new Response("Not found", { status: 404 });

async function mcp(req: Request): Promise<Response> {
  // Sem sessão: um servidor e um transporte por requisição (o Worker não guarda estado entre chamadas).
  const server = new McpServer({ name: "orcamentista-fixdoor", version: "0.2.0" });
  registrar(server);
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  try {
    return await transport.handleRequest(req);
  } finally {
    // Com respostas em JSON, o corpo já está pronto quando handleRequest devolve.
    void server.close();
  }
}

const ADMIN: Record<string, (req: Request, chave: string) => Promise<Response>> = {
  saude: saude.GET,
  mola: mola.GET,
  "rd-oauth": rdOauth.GET,
};

export default {
  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const partes = url.pathname.split("/").filter(Boolean);
    if (partes.length === 0)
      return new Response("Orçamentista FixDoor: conector MCP. Use a URL com a sua chave no claude.ai.", { headers: { "Content-Type": "text/plain; charset=utf-8" } });
    if (partes.length !== 2) return naoEncontrado();
    const [chave, rota] = partes;

    if (rota === "mcp") {
      if (!(await autenticar(chave))) return naoEncontrado();
      return mcp(req);
    }
    const admin = ADMIN[rota];
    if (admin && req.method === "GET" && (await autenticar(chave)) === "admin") return admin(req, chave);
    return naoEncontrado();
  },
};
