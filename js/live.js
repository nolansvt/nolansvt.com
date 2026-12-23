// Chiffres réels de Boring Notch, lus sur mon outil de statistiques.
// Si le service ne répond pas, le bloc reste masqué : aucun chiffre inventé ni périmé.
(() => {
    const STATS_URL = 'https://stats.nolansvt.com/public/boring-notch.json';
    const TIMEOUT_MS = 5000;
    const block = document.getElementById('live');
    if (!block) return;

    const isCount = (value) => Number.isInteger(value) && value > 0;

    function show({ downloads, countries, updated }) {
        const day = new Date(`${updated}T12:00:00`);
        if (!isCount(downloads) || !isCount(countries) || Number.isNaN(day.getTime())) return;
        const number = new Intl.NumberFormat('fr-FR');
        document.getElementById('live-downloads').textContent = number.format(downloads);
        document.getElementById('live-countries').textContent = number.format(countries);
        const time = document.getElementById('live-date');
        time.dateTime = updated;
        time.textContent = day.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
        block.hidden = false;
    }

    fetch(STATS_URL, { credentials: 'omit', signal: AbortSignal.timeout(TIMEOUT_MS) })
        .then((response) => (response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`))))
        .then(show)
        .catch((error) => console.info('Chiffres de Boring Notch indisponibles :', error.message));
})();
