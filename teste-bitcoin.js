// Teste do Bitcoin Calculator (Node, sem navegador e sem dependências).
// Carrega script.js com um mini-DOM e verifica: validação de entrada,
// conta brl/preço e formatação do resultado, erros da API (429, outro HTTP,
// JSON sem preço e falha de rede) e o estado do botão durante a busca.
const fs = require("fs");
const path = require("path");

const DIR = __dirname;
let falhas = 0;
let checks = 0;

function assert(cond, msg) {
  checks++;
  if (!cond) {
    falhas++;
    console.error("  FALHOU: " + msg);
  }
}

const ALERTA_INVALIDO = "Please enter a valid amount in BRL.";
const ALERTA_429 = "Muitas consultas. Aguarde 1 minuto e tente novamente.";
const ALERTA_GENERICO = "Sorry, we couldn't fetch the current Bitcoin price. Please try again later.";
const URL_API = "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=brl";

// ---------- Mini-DOM (só o que script.js usa) ----------

class Element {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.id = "";
    this.value = "";
    this.innerText = "";
    this.disabled = false;
    this._listeners = {};
  }
  addEventListener(type, fn) {
    (this._listeners[type] = this._listeners[type] || []).push(fn);
  }
}

function criarDocument() {
  const byId = {};
  ["brlInput", "calculateBtn", "result"].forEach((id) => {
    const tag = id === "brlInput" ? "input" : (id === "calculateBtn" ? "button" : "div");
    const el = new Element(tag);
    el.id = id;
    byId[id] = el;
  });
  if (byId.calculateBtn) byId.calculateBtn.innerText = "Calculate";
  return {
    _byId: byId,
    getElementById: (id) => byId[id] || null,
  };
}

// ---------- Carrega script.js com fetch/alert mockados ----------

function carregarScript(fetchMock) {
  const document = criarDocument();
  const alertas = [];
  const alert = (msg) => { alertas.push(msg); };
  const src = fs.readFileSync(path.join(DIR, "script.js"), "utf8");
  const exposicao = `
;return {
  validarValor, converterBrlParaBtc, formatarResultado, extrairPrecoBtc,
  calculate, document, alertas,
  get calculateBtn() { return calculateBtn; }
};`;
  const factory = new Function("document", "fetch", "alert", "alertas", src + exposicao);
  const S = factory(document, fetchMock, alert, alertas);
  return S;
}

// Mock de fetch que registra as chamadas e responde conforme o cenário.
function mockFetch(resposta) {
  let chamadas = 0;
  const urls = [];
  const fn = async (url) => {
    chamadas++;
    urls.push(url);
    if (typeof resposta === "function") return resposta(url);
    return resposta;
  };
  fn.chamadas = () => chamadas;
  fn.urls = () => urls;
  return fn;
}

function respostaOk(precoBrl) {
  return {
    ok: true,
    status: 200,
    json: async () => ({ bitcoin: { brl: precoBrl } }),
  };
}

function respostaErro(status, corpo) {
  return {
    ok: false,
    status,
    json: async () => corpo || {},
  };
}

// Silencia o console.error do script durante o teste de falha de rede
// (e confirma que ele foi chamado).
function silenciarConsoleError() {
  const original = console.error;
  let chamadas = 0;
  console.error = (...args) => {
    if (String(args[0]).includes("Error fetching the Bitcoin price")) chamadas++;
  };
  return {
    chamadas: () => chamadas,
    restaurar: () => { console.error = original; },
  };
}

// ---------- (a) Funções puras ----------

function testeFuncoesPuras() {
  console.log("(a) funções puras: validarValor, converterBrlParaBtc, formatarResultado, extrairPrecoBtc");
  const S = carregarScript(mockFetch(respostaOk(500000)));

  // validarValor: só número finito maior que zero.
  assert(S.validarValor(100) === true, "validarValor(100) deveria ser true");
  assert(S.validarValor(0.01) === true, "validarValor(0.01) deveria ser true");
  assert(S.validarValor(0) === false, "validarValor(0) deveria ser false");
  assert(S.validarValor(-50) === false, "validarValor(-50) deveria ser false");
  assert(S.validarValor(NaN) === false, "validarValor(NaN) deveria ser false");
  assert(S.validarValor(Infinity) === false, "validarValor(Infinity) deveria ser false");
  assert(S.validarValor("100") === false, "validarValor('100') deveria ser false");

  // converterBrlParaBtc: brl / preço.
  assert(S.converterBrlParaBtc(1000, 500000) === 0.002, "1000 / 500000 deveria ser 0.002");
  assert(S.converterBrlParaBtc(500000, 500000) === 1, "500000 / 500000 deveria ser 1");
  assert(S.converterBrlParaBtc(250, 100000) === 0.0025, "250 / 100000 deveria ser 0.0025");

  // formatarResultado: 6 casas no BTC, 2 casas no BRL.
  assert(
    S.formatarResultado(1000, 0.002) === "You can buy 0.002000 BTC for R$ 1000.00",
    `formatarResultado(1000, 0.002) errado: "${S.formatarResultado(1000, 0.002)}"`
  );
  assert(
    S.formatarResultado(1234.5, 0.004938) === "You can buy 0.004938 BTC for R$ 1234.50",
    `formatarResultado(1234.5, 0.004938) errado: "${S.formatarResultado(1234.5, 0.004938)}"`
  );
  assert(
    S.formatarResultado(1, 0.000002) === "You can buy 0.000002 BTC for R$ 1.00",
    `formatarResultado(1, 0.000002) errado: "${S.formatarResultado(1, 0.000002)}"`
  );

  // extrairPrecoBtc: número ou null.
  assert(S.extrairPrecoBtc({ bitcoin: { brl: 500000 } }) === 500000, "deveria extrair 500000");
  assert(S.extrairPrecoBtc({ bitcoin: {} }) === null, "JSON sem brl deveria dar null");
  assert(S.extrairPrecoBtc({}) === null, "JSON vazio deveria dar null");
  assert(S.extrairPrecoBtc(null) === null, "null deveria dar null");
  assert(S.extrairPrecoBtc(undefined) === null, "undefined deveria dar null");
  assert(S.extrairPrecoBtc({ bitcoin: { brl: 0 } }) === null, "preço 0 deveria dar null");
}

// ---------- (b) Entrada inválida: alerta e sem chamada à API ----------

async function testeEntradaInvalida() {
  console.log("(b) entrada inválida: alerta e nenhuma chamada à API");
  const casos = [
    ["", "vazio"],
    ["0", "zero"],
    ["-50", "negativo"],
    ["abc", "texto"],
  ];
  for (const [valor, rotulo] of casos) {
    const fetchMock = mockFetch(respostaOk(500000));
    const S = carregarScript(fetchMock);
    S.document._byId.brlInput.value = valor;
    await S.calculate();
    assert(fetchMock.chamadas() === 0, `entrada ${rotulo} (${JSON.stringify(valor)}): não deveria chamar a API`);
    assert(
      S.alertas.length === 1 && S.alertas[0] === ALERTA_INVALIDO,
      `entrada ${rotulo}: alerta deveria ser "${ALERTA_INVALIDO}", foi ${JSON.stringify(S.alertas)}`
    );
    assert(S.document._byId.result.innerText === "", `entrada ${rotulo}: o resultado deveria continuar vazio`);
    assert(S.calculateBtn.disabled === false, `entrada ${rotulo}: o botão não deveria ficar desabilitado`);
    assert(S.calculateBtn.innerText === "Calculate", `entrada ${rotulo}: o texto do botão deveria continuar "Calculate"`);
  }
}

// ---------- (c) Sucesso: conta e formatação com preço mockado ----------

async function testeSucesso() {
  console.log("(c) sucesso: conta brl/preço e formatação com preço mockado");
  const fetchMock = mockFetch(respostaOk(500000));
  const S = carregarScript(fetchMock);
  S.document._byId.brlInput.value = "1000";
  await S.calculate();
  assert(fetchMock.chamadas() === 1, "deveria chamar a API uma vez");
  assert(fetchMock.urls()[0] === URL_API, `URL da API errada: ${fetchMock.urls()[0]}`);
  assert(S.alertas.length === 0, `não deveria alertar nada, alertou ${JSON.stringify(S.alertas)}`);
  assert(
    S.document._byId.result.innerText === "You can buy 0.002000 BTC for R$ 1000.00",
    `resultado errado: "${S.document._byId.result.innerText}"`
  );
  assert(S.calculateBtn.disabled === false, "o botão deveria estar habilitado após o cálculo");
  assert(S.calculateBtn.innerText === "Calculate", "o texto do botão deveria voltar para 'Calculate'");

  // Outro valor/preço, para conferir o arredondamento do toFixed.
  const fetchMock2 = mockFetch(respostaOk(250000));
  const S2 = carregarScript(fetchMock2);
  S2.document._byId.brlInput.value = "1234.5";
  await S2.calculate();
  assert(
    S2.document._byId.result.innerText === "You can buy 0.004938 BTC for R$ 1234.50",
    `resultado 2 errado: "${S2.document._byId.result.innerText}"`
  );
}

// ---------- (d) Erros da API ----------

async function testeErrosApi() {
  console.log("(d) erros da API: 429, outro HTTP, JSON sem preço e falha de rede");

  // 429: alerta em português pedindo para aguardar.
  const S429 = carregarScript(mockFetch(respostaErro(429)));
  S429.document._byId.brlInput.value = "100";
  await S429.calculate();
  assert(
    S429.alertas.length === 1 && S429.alertas[0] === ALERTA_429,
    `429: alerta deveria ser "${ALERTA_429}", foi ${JSON.stringify(S429.alertas)}`
  );
  assert(S429.document._byId.result.innerText === "", "429: o resultado deveria continuar vazio");
  assert(S429.calculateBtn.disabled === false, "429: o botão deveria ser reabilitado");
  assert(S429.calculateBtn.innerText === "Calculate", "429: o texto do botão deveria voltar para 'Calculate'");

  // Outro HTTP (500): alerta com o status.
  const S500 = carregarScript(mockFetch(respostaErro(500)));
  S500.document._byId.brlInput.value = "100";
  await S500.calculate();
  assert(
    S500.alertas.length === 1 &&
      S500.alertas[0] === "Sorry, we couldn't fetch the current Bitcoin price (HTTP 500). Please try again later.",
    `500: alerta errado: ${JSON.stringify(S500.alertas)}`
  );
  assert(S500.document._byId.result.innerText === "", "500: o resultado deveria continuar vazio");
  assert(S500.calculateBtn.disabled === false, "500: o botão deveria ser reabilitado");

  // JSON sem preço: alerta genérico.
  const SsemPreco2 = carregarScript(mockFetch({ ok: true, status: 200, json: async () => ({}) }));
  SsemPreco2.document._byId.brlInput.value = "100";
  await SsemPreco2.calculate();
  assert(
    SsemPreco2.alertas.length === 1 && SsemPreco2.alertas[0] === ALERTA_GENERICO,
    `JSON sem preço: alerta deveria ser o genérico, foi ${JSON.stringify(SsemPreco2.alertas)}`
  );
  assert(SsemPreco2.document._byId.result.innerText === "", "JSON sem preço: o resultado deveria continuar vazio");
  assert(SsemPreco2.calculateBtn.disabled === false, "JSON sem preço: o botão deveria ser reabilitado");

  // Falha de rede (fetch rejeita): alerta genérico e erro no console.
  const silencio = silenciarConsoleError();
  const Srede = carregarScript(mockFetch(async () => { throw new Error("network down"); }));
  Srede.document._byId.brlInput.value = "100";
  await Srede.calculate();
  silencio.restaurar();
  assert(
    Srede.alertas.length === 1 && Srede.alertas[0] === ALERTA_GENERICO,
    `falha de rede: alerta deveria ser o genérico, foi ${JSON.stringify(Srede.alertas)}`
  );
  assert(silencio.chamadas() === 1, "falha de rede: o erro deveria ser registrado no console");
  assert(Srede.document._byId.result.innerText === "", "falha de rede: o resultado deveria continuar vazio");
  assert(Srede.calculateBtn.disabled === false, "falha de rede: o botão deveria ser reabilitado");
  assert(Srede.calculateBtn.innerText === "Calculate", "falha de rede: o texto do botão deveria voltar para 'Calculate'");
}

// ---------- (e) Botão desabilitado durante a busca ----------

async function testeBotaoDuranteBusca() {
  console.log("(e) botão desabilitado durante a busca e reabilitado depois");
  let resolverFetch;
  const fetchPendente = new Promise((resolve) => { resolverFetch = resolve; });
  const S = carregarScript(mockFetch(() => fetchPendente));
  S.document._byId.brlInput.value = "1000";

  const promessa = S.calculate();
  // Dá um tick para o calculate() chegar no await do fetch.
  await new Promise((r) => setTimeout(r, 0));
  assert(S.calculateBtn.disabled === true, "o botão deveria estar desabilitado durante a busca");
  assert(S.calculateBtn.innerText === "Buscando preço...", `texto durante a busca errado: "${S.calculateBtn.innerText}"`);

  resolverFetch(respostaOk(500000));
  await promessa;
  assert(S.calculateBtn.disabled === false, "o botão deveria ser reabilitado após a busca");
  assert(S.calculateBtn.innerText === "Calculate", "o texto do botão deveria voltar para 'Calculate'");
  assert(
    S.document._byId.result.innerText === "You can buy 0.002000 BTC for R$ 1000.00",
    `resultado após a espera errado: "${S.document._byId.result.innerText}"`
  );
}

// ---------- Roda tudo ----------

(async () => {
  try {
    testeFuncoesPuras();
    await testeEntradaInvalida();
    await testeSucesso();
    await testeErrosApi();
    await testeBotaoDuranteBusca();
  } catch (e) {
    falhas++;
    console.error("  EXCEÇÃO: " + (e && e.stack ? e.stack : e));
  }
  console.log(`\n${checks - falhas}/${checks} verificações passaram.`);
  if (falhas > 0) {
    console.error(`${falhas} falha(s).`);
    process.exit(1);
  } else {
    console.log("Tudo certo!");
  }
})();
