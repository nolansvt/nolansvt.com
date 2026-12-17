// Assemble la scène et fait voyager la caméra d'une pièce à l'autre.
// Si Three.js ou WebGL manquent, tour.js passe la page en mode lecture.
const BOARD_TILT = -0.22;          // l'échiquier est posé de biais sur la table
const BOARD_OFFSET = { x: 0.6, z: 0.8 };
const LIFT_SELECTED = 0.35;
const LIFT_HOVER = 0.12;
const DESKTOP_MIN_WIDTH = 900;

// Point de vue de chaque étape, autour de la pièce : angle horizontal, hauteur, distance.
const VIEWS = [
    { theta: 0.42, phi: 0.98, radius: 29 },      // vue d'ensemble de la table
    { theta: 0.75, phi: 1.02, radius: 9.5 },
    { theta: -0.55, phi: 1.0, radius: 9.5 },
    { theta: 0.65, phi: 1.04, radius: 9.5 },
    { theta: 0.2, phi: 1.0, radius: 10 },
    { theta: 0.55, phi: 1.02, radius: 9.5 },
    { theta: -0.35, phi: 1.04, radius: 9 },
    { theta: Math.PI - 0.45, phi: 1.0, radius: 10.5 }, // côté noir
];

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function giveUp(reason, error) {
    console.warn(`Table 3D indisponible (${reason}) :`, error);
    window.dispatchEvent(new CustomEvent('tour:no3d'));
}

async function start() {
    let THREE;
    let chess;
    let room;
    try {
        THREE = await import('three');
        chess = await import('./pieces.js');
        room = await import('./room.js');
    } catch (error) {
        giveUp('chargement', error);
        return;
    }

    const canvas = document.getElementById('canvas');
    const sceneBox = document.getElementById('scene');
    let renderer;
    try {
        renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    } catch (error) {
        giveUp('WebGL', error);
        return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    const scene = new THREE.Scene();
    room.buildRoomScene(scene);

    const { board, pieces, occupancy } = chess.buildChessSet();
    board.position.set(BOARD_OFFSET.x, room.TABLE_TOP_Y + 0.25, BOARD_OFFSET.z);
    board.rotation.y = BOARD_TILT;
    scene.add(board);

    const tourPieces = window.tourState.pieces.map((square) => pieces.get(square));
    tourPieces.forEach((piece, index) => { piece.userData.step = index; });

    // Pastilles bleues sur les cases où la pièce choisie peut aller.
    const dotMaterial = new THREE.MeshBasicMaterial({ color: 0x2450e6, transparent: true, opacity: 0.5 });
    const dotGeometry = new THREE.CircleGeometry(0.17, 32);
    const moveDots = Array.from({ length: 28 }, () => {
        const dot = new THREE.Mesh(dotGeometry, dotMaterial);
        dot.rotation.x = -Math.PI / 2;
        dot.visible = false;
        board.add(dot);
        return dot;
    });

    const camera = new THREE.PerspectiveCamera(36, 1, 0.5, 200);
    const rig = { target: new THREE.Vector3(), theta: 0, phi: 0, radius: 0 };
    const goal = { target: new THREE.Vector3(), theta: 0, phi: 0, radius: 0 };
    let selected = 0;
    let hovered = -1;

    function pieceFocus(index) {
        if (index === 0) return board.localToWorld(new THREE.Vector3(0, 0.2, 0.5));
        const piece = tourPieces[index];
        return board.localToWorld(piece.position.clone().setY(0.75));
    }

    function select(index, { instant = false } = {}) {
        selected = index;
        const view = VIEWS[index];
        goal.target.copy(pieceFocus(index));
        goal.theta = view.theta + BOARD_TILT;
        goal.phi = view.phi;
        goal.radius = view.radius * (camera.aspect < 1 ? 1.45 : 1);

        const piece = tourPieces[index];
        const moves = index === 0 ? [] : chess.legalMoves(piece.userData.type, piece.userData.color, piece.userData.square, occupancy);
        moveDots.forEach((dot, i) => {
            dot.visible = Boolean(moves[i]);
            if (!moves[i]) return;
            const { x, z } = chess.squareToLocal(moves[i]);
            dot.position.set(x, 0.065, z);
        });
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
        camera.aspect = width / height;
        // Sur ordinateur, le texte occupe la gauche : on décale l'image vers la droite.
        if (width >= DESKTOP_MIN_WIDTH) camera.setViewOffset(width, height, -width * 0.17, 0, width, height);
        else camera.clearViewOffset();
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
    const lookAt = new THREE.Vector3();
    function frame() {
        requestAnimationFrame(frame);
        const dt = Math.min(clock.getDelta(), 0.1);
        if (!visible || document.body.classList.contains('reading')) return;
        const ease = reduceMotion ? 1 : 1 - Math.pow(0.035, dt);

        rig.target.lerp(goal.target, ease);
        rig.theta += (goal.theta - rig.theta) * ease;
        rig.phi += (goal.phi - rig.phi) * ease;
        rig.radius += (goal.radius - rig.radius) * ease;

        const sway = reduceMotion ? 0 : Math.sin(clock.elapsedTime * 0.25) * 0.03;
        const theta = rig.theta + sway;
        camera.position.set(
            rig.target.x + rig.radius * Math.sin(rig.phi) * Math.sin(theta),
            rig.target.y + rig.radius * Math.cos(rig.phi),
            rig.target.z + rig.radius * Math.sin(rig.phi) * Math.cos(theta),
        );
        camera.lookAt(lookAt.copy(rig.target));

        tourPieces.forEach((piece, index) => {
            const isSelected = index === selected;
            const lift = isSelected ? LIFT_SELECTED : index === hovered ? LIFT_HOVER : 0;
            piece.userData.lift += (lift - piece.userData.lift) * ease;
            piece.position.y = piece.userData.baseY + piece.userData.lift;
            const glow = isSelected ? 0.55 : index === hovered ? 0.25 : 0;
            const material = piece.userData.material;
            material.emissiveIntensity += (glow - material.emissiveIntensity) * ease;
        });

        renderer.render(scene, camera);
    }
    frame();
    sceneBox.classList.add('scene--ready');
}

start();
