// Visite guidée : une étape par pièce. Fonctionne aussi sans la 3D.
(() => {
    const stops = [...document.querySelectorAll('.stop')];
    const dotsList = document.getElementById('dots');
    const prevButton = document.getElementById('prev');
    const nextButton = document.getElementById('next');
    const counter = document.getElementById('count');
    const intro = document.getElementById('intro');
    const bar = document.getElementById('bar');
    const total = stops.length;
    let current = 0;

    const dots = stops.map((stop, index) => {
        const item = document.createElement('li');
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = stop.querySelector('.stop-piece span').textContent;
        button.setAttribute('aria-label', stop.querySelector('h1, h2').textContent);
        button.addEventListener('click', () => show(index));
        item.append(button);
        dotsList.append(item);
        return button;
    });

    function render() {
        stops.forEach((stop, i) => { stop.hidden = i !== current; });
        dots.forEach((dot, i) => {
            if (i === current) dot.setAttribute('aria-current', 'step');
            else dot.removeAttribute('aria-current');
        });
        counter.textContent = `${current + 1} / ${total}`;
        prevButton.disabled = current === 0;
        nextButton.disabled = current === total - 1;
        nextButton.classList.toggle('arrow--pulse', current === 0);
    }

    function show(index) {
        const next = Math.max(0, Math.min(total - 1, index));
        if (next === current) return;
        current = next;
        render();
        stops[current].scrollTop = 0;
        window.dispatchEvent(new CustomEvent('tour:show', { detail: { index: current } }));
    }

    // Sans 3D : toutes les fiches s'affichent les unes sous les autres.
    function setReading() {
        document.body.classList.add('reading');
        stops.forEach((stop) => { stop.hidden = false; });
    }

    prevButton.addEventListener('click', () => show(current - 1));
    nextButton.addEventListener('click', () => show(current + 1));

    // Clic sur une pièce dans la scène 3D.
    window.addEventListener('tour:select', (event) => show(event.detail.index));

    document.addEventListener('keydown', (event) => {
        if (document.body.classList.contains('reading')) return;
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        // Les flèches ne pilotent la visite que si l'intro est à l'écran.
        if (intro.getBoundingClientRect().bottom < window.innerHeight * 0.5) return;
        if (event.key === 'ArrowRight') show(current + 1);
        else if (event.key === 'ArrowLeft') show(current - 1);
        else return;
        event.preventDefault();
    });

    // Sans 3D, la page passe d'elle-même en mode lecture.
    window.addEventListener('tour:no3d', () => {
        document.body.classList.add('no3d');
        setReading();
    });

    // La barre du haut prend un fond une fois l'intro passée.
    const updateBar = () => bar.classList.toggle('bar--solid', intro.getBoundingClientRect().bottom < 80);
    window.addEventListener('scroll', updateBar, { passive: true });
    updateBar();

    window.tourState = { get current() { return current; }, pieces: stops.map((s) => s.dataset.piece) };
    render();
})();
