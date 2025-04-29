async function calculate() {
  const brl = parseFloat(document.getElementById('brlInput').value);
  if (!brl || brl <= 0) {
    alert("Please enter a valid amount in BRL.");
    return;
  }

  try {
    // Faz a requisição para a API do CoinGecko para obter o preço do Bitcoin em BRL
    const res = await fetch('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=brl');
    const data = await res.json();
    const btcPrice = data.bitcoin.brl;

    // Calcula a quantidade de Bitcoin que o valor em BRL corresponde
    const bitcoins = brl / btcPrice;

    // Exibe o resultado na tela
    document.getElementById('result').innerText = `You can buy ${bitcoins.toFixed(6)} BTC for R$ ${brl.toFixed(2)}`;
  } catch (error) {
    console.error('Error fetching the Bitcoin price:', error);
    alert("Sorry, we couldn't fetch the current Bitcoin price. Please try again later.");
  }
}
