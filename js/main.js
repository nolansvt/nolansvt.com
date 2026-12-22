// Assemble la scène, fait voyager la caméra d'une pièce à l'autre
// et accroche la bulle d'infos à la pièce choisie.
// Si Three.js ou WebGL manquent, tour.js passe la page en mode lecture.
const BOARD_TILT = -0.22;          // l'échiquier est posé de biais sur la table
const BOARD_OFFSET = { x: 0.6, z: 0.8 };
const LIFT_SELECTED = 0.35;
const LIFT_HOVER = 0.12;
const DESKTOP_MIN_WIDTH = 900;
const BUBBLE_GAP = 84;             // espace entre la pièce et sa bulle, en pixels
const SCREEN_MARGIN = 20;
const BAR_HEIGHT = 72;
const OVERVIEW_MARGIN = 48;
const SHADOW_EVERY = 4;
const BLUR_FADE_SECONDS = 0.4;
const LEADER_SNAP = 40;             // distance, en pixels, à laquelle le trait apparaît en fin de trajet
const SHORT_SCREEN = 860;           // en dessous, les commandes tiennent sur une ligne (voir styles.css)

// Point de vue de chaque étape, autour de la pièce : angle horizontal, hauteur, distance.
const VIEWS = [
    { theta: 0.42, phi: 0.98, radius: 27 },      // vue d'ensemble de la table
    { theta: 0.75, phi: 1.02, radius: 10 },
    { theta: -0.55, phi: 1.0, radius: 10 },
    { theta: 0.65, phi: 1.04, radius: 10 },
    { theta: -0.6, phi: 1.0, radius: 10 },
    { theta: 0.2, phi: 1.0, radius: 10.5 },
    { theta: 0.55, phi: 1.02, radius: 10 },
    { theta: -0.35, phi: 1.04, radius: 9.5 },
    { theta: Math.PI - 0.45, phi: 1.0, radius: 11 }, // côté noir
];

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (value, min, max) => Math.min(Math.max(value, min), Math.max(min, max));

// Place réservée aux commandes en bas de l'écran.
const bottomSpace = (height) => (height <= SHORT_SCREEN ? 92 : 130);

function giveUp(reason, error) {
    console.warn(`Table 3D indisponible (${reason}) :`, error);
    window.dispatchEvent(new CustomEvent('tour:no3d'));
}

async function loadModules() {
    const [THREE, chess, room, env, render] = await Promise.all([
        import('three'),
        import('./pieces.js'),
        import('./room.js'),
        import('three/addons/environments/RoomEnvironment.js'),
        import('./render.js'),
    ]);
    return { THREE, chess, room, render, RoomEnvironment: env.RoomEnvironment };
}

// Trait qui relie la pièce (point de départ) au bord de la bulle.
function drawLeader(leader, from, to) {
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    leader.style.width = `${length}px`;
    leader.style.transform = `translate(${from.x}px, ${from.y}px) rotate(${angle}rad)`;
}

// Place la bulle à côté de la pièce (ordinateur) ou en bas de l'écran (téléphone).
// anchor : position de la pièce une fois la caméra arrivée, pour que la bulle ne bouge pas en route.
// Renvoie le point où le trait touche la bulle, ou null s'il n'y a pas de trait.
function placeBubble(tour, anchor, width, height, origin, isOverview) {
    const box = tour.getBoundingClientRect();
    if (width < DESKTOP_MIN_WIDTH) {
        const boxLeft = box.left - origin.left;
        const boxTop = box.top - origin.top;
        const tailX = clamp(anchor.x - boxLeft, 28, box.width - 28);
        const isAbove = anchor.y < boxTop;
        tour.dataset.side = isAbove ? 'below' : 'none';
        tour.style.setProperty('--tail-x', `${tailX}px`);
        tour.style.transform = '';
        return isAbove ? { x: boxLeft + tailX, y: boxTop - 12 } : null;
    }
    const lowest = height - box.height - bottomSpace(height);
    // Vue d'ensemble : la fiche va au bord droit pour laisser voir l'échiquier.
    if (isOverview) {
        const left = Math.round(width - box.width - OVERVIEW_MARGIN);
        const top = Math.round(clamp((height - box.height) * 0.4, BAR_HEIGHT + SCREEN_MARGIN, lowest));
        tour.dataset.side = 'none';
        tour.style.transform = `translate(${left}px, ${top}px)`;
        return null;
    }
    const fitsRight = anchor.x + BUBBLE_GAP + box.width < width - SCREEN_MARGIN;
    const wanted = fitsRight ? anchor.x + BUBBLE_GAP : anchor.x - BUBBLE_GAP - box.width;
    const left = Math.round(Math.max(SCREEN_MARGIN, wanted));
    const top = Math.round(clamp(anchor.y - box.height * 0.35, BAR_HEIGHT + SCREEN_MARGIN, lowest));
    const tailY = clamp(anchor.y - top, 28, box.height - 28);
    tour.dataset.side = fitsRight ? 'right' : 'left';
    tour.style.setProperty('--tail-y', `${tailY}px`);
    tour.style.transform = `translate(${left}px, ${top}px)`;
    return { x: fitsRight ? left - 12 : left + box.width + 12, y: top + tailY };
}

// Laisse le navigateur afficher la page avant un calcul lourd.
const nextPaint = () => new Promise((resolve) => { setTimeout(resolve, 30); });

async function start() {
    await nextPaint();
    let m;
    try {
        m = await loadModules();
    } catch (error) {
        giveUp('chargement', error);
        return;
    }
    const { THREE, chess, room } = m;

    const canvas = document.getElementById('canvas');
    const sceneBox = document.getElementById('scene');
    const tour = document.getElementById('tour');
    let renderer;
    try {
        renderer = m.render.createRenderer(canvas);
    } catch (error) {
        giveUp('WebGL', error);
        return;
    }

    const scene = new THREE.Scene();
    room.buildRoomScene(scene);
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new m.RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.3;

    await nextPaint();
    const { board, pieces, occupancy } = chess.buildChessSet();
    board.position.set(BOARD_OFFSET.x, room.TABLE_TOP_Y + 0.38, BOARD_OFFSET.z);
    board.rotation.y = BOARD_TILT;
    scene.add(board);

    const tourPieces = window.tourState.pieces.map((square) => pieces.get(square));
    tourPieces.forEach((piece, index) => { piece.userData.step = index; });

    // Pastilles bleues sur les cases où la pièce choisie peut aller.
    const dotMaterial = new THREE.MeshBasicMaterial({ color: 0x2450e6, transparent: true, opacity: 0.55 });
    const dotGeometry = new THREE.CircleGeometry(0.16, 40);
    const moveDots = Array.from({ length: 28 }, () => {
        const dot = new THREE.Mesh(dotGeometry, dotMaterial);
        dot.rotation.x = -Math.PI / 2;
        dot.visible = false;
        board.add(dot);
        return dot;
    });
    // Anneau lumineux sous la pièce choisie.
    const ringMaterial = new THREE.MeshBasicMaterial({ color: 0x3d68ff, transparent: true, opacity: 0.9 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.035, 16, 80), ringMaterial);
    ring.rotation.x = -Math.PI / 2;
    board.add(ring);

    const camera = new THREE.PerspectiveCamera(34, 1, 0.5, 200);
    const pipeline = m.render.createPipeline(renderer, scene, camera);
    const leader = document.getElementById('leader');
    const goalCamera = camera.clone();
    const rig = { target: new THREE.Vector3(), theta: 0, phi: 0, radius: 0 };
    const goal = { target: new THREE.Vector3(), theta: 0, phi: 0, radius: 0 };
    let selected = 0;
    let hovered = -1;

    // On ne dessine que si la scène est à l'écran et que quelque chose bouge.
    let ready = false;
    let visible = true;
    let onScreen = true;
    let dirty = true;
    let shadowsStale = true;
    let frameCount = 0;
    let blur = 0;
    let goalAnchor = { x: 0, y: 0 };  // place finale de la pièce à l'écran
    let leaderEnd = null;             // point où le trait touche la bulle

    function pieceFocus(index) {
        if (index === 0) return board.localToWorld(new THREE.Vector3(0, 0.2, 0.5));
        return board.localToWorld(tourPieces[index].position.clone().setY(0.75));
    }

    function select(index, { instant = false } = {}) {
        selected = index;
        const view = VIEWS[index];
        goal.target.copy(pieceFocus(index));
        goal.theta = view.theta + BOARD_TILT;
        goal.phi = view.phi;
        goal.radius = view.radius * (camera.aspect < 1 ? 1.5 : 1);

        const piece = tourPieces[index];
        const moves = index === 0 ? [] : chess.legalMoves(piece.userData.type, piece.userData.color, piece.userData.square, occupancy);
        moveDots.forEach((dot, i) => {
            dot.visible = Boolean(moves[i]);
            if (!moves[i]) return;
            const { x, z } = chess.squareToLocal(moves[i]);
            dot.position.set(x, 0.065, z);
        });
        const { x, z } = chess.squareToLocal(piece.userData.square);
        ring.position.set(x, 0.07, z);
        if (instant) {
            rig.target.copy(goal.target);
            Object.assign(rig, { theta: goal.theta, phi: goal.phi, radius: goal.radius });
        }
    }

    function resize() {
        const width = sceneBox.clientWidth;
        const height = sceneBox.clientHeight;
        if (!width || !height) return;
        renderer.setSize(width, height, false);
        pipeline.setSize(width, height);
        dirty = true;
        camera.aspect = width / height;
        // On décale l'image pour laisser la place à la bulle :
        // la pièce passe à gauche sur ordinateur, en haut sur téléphone.
        if (width >= DESKTOP_MIN_WIDTH) camera.setViewOffset(width, height, width * 0.12, 0, width, height);
        else camera.setViewOffset(width, height, 0, height * 0.2, width, height);
        camera.updateProjectionMatrix();
        select(selected, { instant: true });
        layoutBubble();
        // Changer la taille vide le canvas : on redessine tout de suite, sinon la 3D disparaît.
        if (ready) draw();
    }

    window.addEventListener('tour:show', (event) => {
        select(event.detail.index);
        layoutBubble();
    });

    // Survol et clic sur les pièces de la visite.
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    function stepAt(event) {
        const rect = canvas.getBoundingClientRect();
        pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
        raycaster.setFromCamera(pointer, camera);
        let node = raycaster.intersectObjects(tourPieces, true)[0]?.object;
        while (node && node.userData.step === undefined) node = node.parent;
        return node ? node.userData.step : -1;
    }
    canvas.addEventListener('pointermove', (event) => {
        const next = stepAt(event);
        if (next !== hovered) dirty = true;
        hovered = next;
        canvas.style.cursor = hovered >= 0 ? 'pointer' : '';
    });
    canvas.addEventListener('pointerleave', () => { hovered = -1; dirty = true; });
    canvas.addEventListener('click', (event) => {
        const step = stepAt(event);
        if (step >= 0) window.dispatchEvent(new CustomEvent('tour:select', { detail: { index: step } }));
    });

    document.addEventListener('visibilitychange', () => { visible = !document.hidden; dirty = true; });
    new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; dirty = true; }).observe(sceneBox);
    window.addEventListener('tour:show', () => { dirty = true; });
    // Sans contexte graphique (mise en veille, pilote relancé), on passe aux fiches seules.
    canvas.addEventListener('webglcontextlost', (event) => giveUp('contexte perdu', event));

    const clock = new THREE.Clock();

    // Renvoie true tant qu'une pièce est encore en train de monter ou descendre.
    function animatePieces(ease) {
        let moving = false;
        tourPieces.forEach((piece, index) => {
            const isSelected = index === selected;
            const lift = isSelected ? LIFT_SELECTED : index === hovered ? LIFT_HOVER : 0;
            if (Math.abs(lift - piece.userData.lift) > 0.002) moving = true;
            piece.userData.lift += (lift - piece.userData.lift) * ease;
            piece.position.y = piece.userData.baseY + piece.userData.lift;
            const glow = isSelected ? 0.06 : index === hovered ? 0.04 : 0;
            const material = piece.userData.material;
            material.emissiveIntensity += (glow - material.emissiveIntensity) * ease;
        });
        return moving;
    }

    function cameraMoving() {
        return rig.target.distanceTo(goal.target) > 0.002
            || Math.abs(goal.theta - rig.theta) > 0.0005
            || Math.abs(goal.phi - rig.phi) > 0.0005
            || Math.abs(goal.radius - rig.radius) > 0.005;
    }

    function placeCamera(target, pose) {
        target.position.set(
            pose.target.x + pose.radius * Math.sin(pose.phi) * Math.sin(pose.theta),
            pose.target.y + pose.radius * Math.cos(pose.phi),
            pose.target.z + pose.radius * Math.sin(pose.phi) * Math.cos(pose.theta),
        );
        target.lookAt(pose.target);
        target.updateMatrixWorld();
    }

    // Position à l'écran du haut de la pièce choisie, vue par la caméra donnée.
    function pieceOnScreen(viewer, lift) {
        const piece = tourPieces[selected];
        const top = new THREE.Vector3(0, 1.1 * piece.scale.y, 0)
            .add(piece.position)
            .setY(piece.userData.baseY + lift + 1.1 * piece.scale.y);
        const point = board.localToWorld(top).project(viewer);
        return { x: (point.x * 0.5 + 0.5) * sceneBox.clientWidth, y: (-point.y * 0.5 + 0.5) * sceneBox.clientHeight };
    }

    // Place la bulle une seule fois, là où la pièce sera à la fin du trajet.
    function layoutBubble() {
        goalCamera.copy(camera);
        placeCamera(goalCamera, goal);
        goalAnchor = pieceOnScreen(goalCamera, LIFT_SELECTED);
        leaderEnd = placeBubble(tour, goalAnchor, sceneBox.clientWidth, sceneBox.clientHeight, sceneBox.getBoundingClientRect(), selected === 0);
        dirty = true;
    }

    function updateLeader() {
        const now = pieceOnScreen(camera, tourPieces[selected].userData.lift);
        const arrived = Math.hypot(now.x - goalAnchor.x, now.y - goalAnchor.y) < LEADER_SNAP;
        const shown = Boolean(leaderEnd) && arrived;
        leader.style.opacity = shown ? '1' : '0';
        if (shown) drawLeader(leader, now, leaderEnd);
    }

    function draw() {
        placeCamera(camera, rig);
        pipeline.setFocus(camera.position.distanceTo(rig.target));
        pipeline.render();
        updateLeader();
    }

    function frame() {
        requestAnimationFrame(frame);
        const dt = Math.min(clock.getDelta(), 0.1);
        if (!visible || !onScreen || document.body.classList.contains('reading')) return;
        const ease = reduceMotion ? 1 : 1 - Math.pow(0.035, dt);
        const moving = cameraMoving();
        const piecesMoving = animatePieces(ease);
        // Le flou de profondeur, coûteux, revient en douceur une fois la caméra arrêtée.
        const settling = !moving && blur < 1;
        if (!moving && !piecesMoving && !settling && !dirty) return;
        dirty = false;
        blur = moving ? 0 : Math.min(1, blur + dt / BLUR_FADE_SECONDS);
        pipeline.setBlur(blur);
        // Ombres : une image sur quatre pendant que les pièces bougent, puis une dernière à l'arrêt.
        const shadowsDue = piecesMoving ? frameCount % SHADOW_EVERY === 0 : shadowsStale;
        if (shadowsDue) renderer.shadowMap.needsUpdate = true;
        shadowsStale = piecesMoving;
        frameCount += 1;

        rig.target.lerp(goal.target, ease);
        rig.theta += (goal.theta - rig.theta) * ease;
        rig.phi += (goal.phi - rig.phi) * ease;
        rig.radius += (goal.radius - rig.radius) * ease;

        draw();
    }

    resize();
    await pipeline.compile();
    document.body.classList.add('has3d');
    sceneBox.classList.add('scene--ready');
    resize();
    ready = true;
    frame();
    new ResizeObserver(resize).observe(sceneBox);
    // La fiche change de taille (police chargée, autre étape) : on la replace.
    new ResizeObserver(layoutBubble).observe(tour);
}

start().catch((error) => giveUp('scène', error));
