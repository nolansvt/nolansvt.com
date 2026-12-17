// Navigation entre les pièces de l'échiquier (fonctionne aussi sans la 3D).
(() => {
    const hero = document.querySelector('.chess-hero');
    if (!hero) return;

    const cards = [...hero.querySelectorAll('.chess-card')];
    const dots = [...hero.querySelectorAll('.chess-dots button')];
    const prevButton = document.getElementById('chessPrev');
    const nextButton = document.getElementById('chessNext');
    const counter = document.getElementById('chessCount');
    const total = cards.length;
    let current = 0;

    function render() {
        cards.forEach((card, i) => { card.hidden = i !== current; });
        dots.forEach((dot, i) => {
            const active = i === current;
            dot.classList.toggle('active', active);
            if (active) dot.setAttribute('aria-current', 'step');
            else dot.removeAttribute('aria-current');
        });
        counter.textContent = `${current + 1} / ${total}`;
    }

    function show(index) {
        const next = (index + total) % total;
        if (next === current) return;
        current = next;
        render();
        window.dispatchEvent(new CustomEvent('chess:show', { detail: { index: current } }));
    }

    prevButton.addEventListener('click', () => show(current - 1));
    nextButton.addEventListener('click', () => show(current + 1));
    dots.forEach((dot) => dot.addEventListener('click', () => show(Number(dot.dataset.index))));

    // Clic sur une pièce dans la scène 3D.
    window.addEventListener('chess:select', (event) => show(event.detail.index));

    // Flèches du clavier, seulement quand l'échiquier est à l'écran.
    document.addEventListener('keydown', (event) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable]')) return;
        const rect = hero.getBoundingClientRect();
        const onScreen = rect.bottom > 120 && rect.top < window.innerHeight * 0.6;
        if (!onScreen) return;
        event.preventDefault();
        show(current + (event.key === 'ArrowRight' ? 1 : -1));
    });

    window.chessState = { get current() { return current; } };
    render();
})();
