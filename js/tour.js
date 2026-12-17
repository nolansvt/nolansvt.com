// Visite guidée : une étape par pièce. Fonctionne aussi sans la 3D.
(() => {
    const stops = [...document.querySelectorAll('.stop')];
    const dotsList = document.getElementById('dots');
    const prevButton = document.getElementById('prev');
    const nextButton = document.getElementById('next');
    const counter = document.getElementById('count');
    const readToggle = document.getElementById('readToggle');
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
        if (window.scrollY > 0) window.scrollTo({ top: 0, behavior: 'smooth' });
        window.dispatchEvent(new CustomEvent('tour:show', { detail: { index: current } }));
    }

    function setReading(reading) {
        document.body.classList.toggle('reading', reading);
        readToggle.setAttribute('aria-pressed', String(reading));
        readToggle.textContent = reading ? 'Revenir à la table' : "Tout lire d'un coup";
        stops.forEach((stop, i) => { stop.hidden = reading ? false : i !== current; });
        window.scrollTo(0, 0);
    }

    prevButton.addEventListener('click', () => show(current - 1));
    nextButton.addEventListener('click', () => show(current + 1));
    readToggle.addEventListener('click', () => setReading(!document.body.classList.contains('reading')));

    // Clic sur une pièce dans la scène 3D.
    window.addEventListener('tour:select', (event) => show(event.detail.index));

    document.addEventListener('keydown', (event) => {
        if (document.body.classList.contains('reading')) return;
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        if (event.key === 'ArrowRight') show(current + 1);
        else if (event.key === 'ArrowLeft') show(current - 1);
        else return;
        event.preventDefault();
    });

    // Sans 3D, la page passe d'elle-même en mode lecture.
    window.addEventListener('tour:no3d', () => {
        document.body.classList.add('no3d');
        setReading(true);
    });

    window.tourState = { get current() { return current; }, pieces: stops.map((s) => s.dataset.piece) };
    render();
})();
