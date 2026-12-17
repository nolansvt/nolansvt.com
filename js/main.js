// Assemble la scène, fait voyager la caméra d'une pièce à l'autre
// et accroche la bulle d'infos à la pièce choisie.
// Si Three.js ou WebGL manquent, tour.js passe la page en mode lecture.
const BOARD_TILT = -0.22;          // l'échiquier est posé de biais sur la table
const BOARD_OFFSET = { x: 0.6, z: 0.8 };
const LIFT_SELECTED = 0.35;
const LIFT_HOVER = 0.12;
const DESKTOP_MIN_WIDTH = 900;
const BUBBLE_GAP = 56;             // espace entre la pièce et sa bulle, en pixels
const SCREEN_MARGIN = 20;
const BAR_HEIGHT = 72;

// Point de vue de chaque étape, autour de la pièce : angle horizontal, hauteur, distance.
const VIEWS = [
    { theta: 0.42, phi: 0.98, radius: 27 },      // vue d'ensemble de la table
    { theta: 0.75, phi: 1.02, radius: 10 },
    { theta: -0.55, phi: 1.0, radius: 10 },
    { theta: 0.65, phi: 1.04, radius: 10 },
    { theta: 0.2, phi: 1.0, radius: 10.5 },
    { theta: 0.55, phi: 1.02, radius: 10 },
    { theta: -0.35, phi: 1.04, radius: 9.5 },
    { theta: Math.PI - 0.45, phi: 1.0, radius: 11 }, // côté noir
];

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (value, min, max) => Math.min(Math.max(value, min), Math.max(min, max));

function giveUp(reason, error) {
    console.warn(`Table 3D indisponible (${reason}) :`, error);
    window.dispatchEvent(new CustomEvent('tour:no3d'));
}

async function loadModules() {
    const [THREE, chess, room, env, composerMod, renderMod, aoMod, outputMod] = await Promise.all([
        import('three'),
        import('./pieces.js'),
        import('./room.js'),
        import('three/addons/environments/RoomEnvironment.js'),
        import('three/addons/postprocessing/EffectComposer.js'),
        import('three/addons/postprocessing/RenderPass.js'),
        import('three/addons/postprocessing/GTAOPass.js'),
        import('three/addons/postprocessing/OutputPass.js'),
    ]);
    return { THREE, chess, room, RoomEnvironment: env.RoomEnvironment, EffectComposer: composerMod.EffectComposer,
        RenderPass: renderMod.RenderPass, GTAOPass: aoMod.GTAOPass, OutputPass: outputMod.OutputPass };
}

// Rendu : ombres douces, reflets d'une pièce virtuelle et ombres de contact (sur ordinateur).
function createRenderer(m, canvas) {
    const { THREE } = m;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    return renderer;
}

function createComposer(m, renderer, scene, camera) {
    if (window.innerWidth < DESKTOP_MIN_WIDTH) return null;
    try {
        const composer = new m.EffectComposer(renderer);
        composer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
        composer.addPass(new m.RenderPass(scene, camera));
        const ao = new m.GTAOPass(scene, camera, window.innerWidth, window.innerHeight);
        ao.updateGtaoMaterial({ radius: 0.9, distanceExponent: 1.4, thickness: 1.5, scale: 1.1 });
        ao.blendIntensity = 0.9;
        composer.addPass(ao);
        composer.addPass(new m.OutputPass());
        return composer;
    } catch (error) {
        console.warn('Ombres de contact désactivées :', error);
        return null;
    }
}

// Place la bulle à côté de la pièce (ordinateur) ou en bas de l'écran (téléphone).
// Trait qui relie la pièce (point de départ) au bord de la bulle.
function drawLeader(leader, fromX, fromY, toX, toY) {
    const length = Math.hypot(toX - fromX, toY - fromY);
    const angle = Math.atan2(toY - fromY, toX - fromX);
    leader.style.width = `${Math.max(0, length)}px`;
    leader.style.transform = `translate(${fromX}px, ${fromY}px) rotate(${angle}rad)`;
}

function createBubblePlacer(tour, leader) {
    return function place(anchorX, anchorY, width, height) {
        const box = tour.getBoundingClientRect();
        if (width < DESKTOP_MIN_WIDTH) {
            const tailX = clamp(anchorX - box.left, 28, box.width - 28);
            tour.dataset.side = anchorY < box.top ? 'below' : 'none';
            tour.style.setProperty('--tail-x', `${tailX}px`);
            tour.style.transform = '';
            drawLeader(leader, anchorX, anchorY, box.left + tailX, box.top - 12);
            return;
        }
        const fitsRight = anchorX + BUBBLE_GAP + box.width < width - SCREEN_MARGIN;
        const left = fitsRight ? anchorX + BUBBLE_GAP : anchorX - BUBBLE_GAP - box.width;
        const top = clamp(anchorY - box.height * 0.35, BAR_HEIGHT + SCREEN_MARGIN, height - box.height - 130);
        tour.dataset.side = fitsRight ? 'right' : 'left';
        tour.style.setProperty('--tail-y', `${clamp(anchorY - top, 28, box.height - 28)}px`);
        const finalLeft = Math.round(Math.max(SCREEN_MARGIN, left));
        tour.style.transform = `translate(${finalLeft}px, ${Math.round(top)}px)`;
        const tailY = clamp(anchorY - top, 28, box.height - 28);
        drawLeader(leader, anchorX, anchorY, fitsRight ? finalLeft - 12 : finalLeft + box.width + 12, top + tailY);
    };
}

async function start() {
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
        renderer = createRenderer(m, canvas);
    } catch (error) {
        giveUp('WebGL', error);
        return;
    }

    const scene = new THREE.Scene();
    room.buildRoomScene(scene);
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new m.RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.55;

    const { board, pieces, occupancy } = chess.buildChessSet();
    board.position.set(BOARD_OFFSET.x, room.TABLE_TOP_Y + 0.25, BOARD_OFFSET.z);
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
    const composer = createComposer(m, renderer, scene, camera);
    const placeBubble = createBubblePlacer(tour, document.getElementById('leader'));
    const rig = { target: new THREE.Vector3(), theta: 0, phi: 0, radius: 0 };
    const goal = { target: new THREE.Vector3(), theta: 0, phi: 0, radius: 0 };
    let selected = 0;
    let hovered = -1;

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
        if (composer) composer.setSize(width, height);
        camera.aspect = width / height;
        // On décale l'image pour laisser la place à la bulle :
        // la pièce passe à gauche sur ordinateur, en haut sur téléphone.
        if (width >= DESKTOP_MIN_WIDTH) camera.setViewOffset(width, height, width * 0.12, 0, width, height);
        else camera.setViewOffset(width, height, 0, height * 0.2, width, height);
        camera.updateProjectionMatrix();
        select(selected, { instant: rig.radius === 0 });
    }
    new ResizeObserver(resize).observe(sceneBox);
    resize();

    window.addEventListener('tour:show', (event) => select(event.detail.index));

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
        hovered = stepAt(event);
        canvas.style.cursor = hovered >= 0 ? 'pointer' : '';
    });
    canvas.addEventListener('pointerleave', () => { hovered = -1; });
    canvas.addEventListener('click', (event) => {
        const step = stepAt(event);
        if (step >= 0) window.dispatchEvent(new CustomEvent('tour:select', { detail: { index: step } }));
    });

    let visible = true;
    document.addEventListener('visibilitychange', () => { visible = !document.hidden; });

    const clock = new THREE.Clock();
    const anchor = new THREE.Vector3();

    function animatePieces(ease, time) {
        tourPieces.forEach((piece, index) => {
            const isSelected = index === selected;
            const lift = isSelected ? LIFT_SELECTED : index === hovered ? LIFT_HOVER : 0;
            piece.userData.lift += (lift - piece.userData.lift) * ease;
            piece.position.y = piece.userData.baseY + piece.userData.lift;
            const glow = isSelected ? 0.35 : index === hovered ? 0.18 : 0;
            const material = piece.userData.material;
            material.emissiveIntensity += (glow - material.emissiveIntensity) * ease;
        });
        ringMaterial.opacity = reduceMotion ? 0.85 : 0.65 + Math.sin(time * 2.4) * 0.25;
    }

    function updateBubble() {
        const piece = tourPieces[selected];
        anchor.set(0, 1.1, 0);
        piece.localToWorld(anchor);
        anchor.project(camera);
        const width = sceneBox.clientWidth;
        const height = sceneBox.clientHeight;
        placeBubble((anchor.x * 0.5 + 0.5) * width, (-anchor.y * 0.5 + 0.5) * height, width, height);
    }

    function frame() {
        requestAnimationFrame(frame);
        const dt = Math.min(clock.getDelta(), 0.1);
        if (!visible || document.body.classList.contains('reading')) return;
        const ease = reduceMotion ? 1 : 1 - Math.pow(0.035, dt);

        rig.target.lerp(goal.target, ease);
        rig.theta += (goal.theta - rig.theta) * ease;
        rig.phi += (goal.phi - rig.phi) * ease;
        rig.radius += (goal.radius - rig.radius) * ease;

        const theta = rig.theta + (reduceMotion ? 0 : Math.sin(clock.elapsedTime * 0.25) * 0.03);
        camera.position.set(
            rig.target.x + rig.radius * Math.sin(rig.phi) * Math.sin(theta),
            rig.target.y + rig.radius * Math.cos(rig.phi),
            rig.target.z + rig.radius * Math.sin(rig.phi) * Math.cos(theta),
        );
        camera.lookAt(rig.target);

        animatePieces(ease, clock.elapsedTime);
        if (composer) composer.render();
        else renderer.render(scene, camera);
        updateBubble();
    }
    frame();
    sceneBox.classList.add('scene--ready');
    document.body.classList.add('has3d');
}

start();
