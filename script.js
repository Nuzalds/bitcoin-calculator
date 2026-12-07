const calculateBtn = document.getElementById('calculateBtn');

// Retorna true só para um número finito maior que zero.
function validarValor(valor) {
  return typeof valor === 'number' && Number.isFinite(valor) && valor > 0;
}

// Converte um valor em BRL para BTC, dado o preço de 1 BTC em BRL.
function converterBrlParaBtc(brl, preco) {
  return brl / preco;
}

// Extrai o preço do Bitcoin em BRL da resposta da API (ou null se ausente).
function extrairPrecoBtc(data) {
  const preco = data && data.bitcoin && data.bitcoin.brl;
  return preco ? preco : null;
}

// Formata a frase de resultado exibida na tela.
function formatarResultado(brl, bitcoins) {
  return `You can buy ${bitcoins.toFixed(6)} BTC for R$ ${brl.toFixed(2)}`;
}

async function calculate() {
  const brl = parseFloat(document.getElementById('brlInput').value);
  if (!validarValor(brl)) {
    alert("Please enter a valid amount in BRL.");
    return;
  }

  calculateBtn.disabled = true;
  calculateBtn.innerText = "Buscando preço...";

  try {
    // Faz a requisição para a API do CoinGecko para obter o preço do Bitcoin em BRL
    const res = await fetch('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=brl');
    if (!res.ok) {
      if (res.status === 429) {
        alert("Muitas consultas. Aguarde 1 minuto e tente novamente.");
      } else {
        alert(`Sorry, we couldn't fetch the current Bitcoin price (HTTP ${res.status}). Please try again later.`);
      }
      return;
    }
    const data = await res.json();
    const btcPrice = extrairPrecoBtc(data);
    if (!btcPrice) {
      alert("Sorry, we couldn't fetch the current Bitcoin price. Please try again later.");
      return;
    }

    // Calcula a quantidade de Bitcoin que o valor em BRL corresponde
    const bitcoins = converterBrlParaBtc(brl, btcPrice);

    // Exibe o resultado na tela
    document.getElementById('result').innerText = formatarResultado(brl, bitcoins);
  } catch (error) {
    console.error('Error fetching the Bitcoin price:', error);
    alert("Sorry, we couldn't fetch the current Bitcoin price. Please try again later.");
  } finally {
    calculateBtn.disabled = false;
    calculateBtn.innerText = "Calculate";
  }
}

calculateBtn.addEventListener('click', calculate);
