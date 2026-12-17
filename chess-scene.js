// Scène 3D de l'échiquier. Si Three.js ou WebGL ne sont pas disponibles,
// la page garde les cartes et les boutons, sans la 3D.
const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

const COLORS = {
    lightSquare: 0xf1f4f9,
    darkSquare: 0xc5d0e2,
    frame: 0x142039,
    piece: 0x1d2a48,
    selected: 0x2450e6,
    move: 0x2450e6,
};

const OVERVIEW = { position: [0, 8.5, 9.5], target: [0, 0, 0.6] };
const FOCUS_OFFSET = { y: 3.4, z: 5.2, xFactor: -0.3 };
const LIFT_SELECTED = 0.22;
const LIFT_HOVER = 0.08;

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function squareToPosition(square) {
    const file = square.charCodeAt(0) - 97;
    const rank = Number(square[1]) - 1;
    return { x: file - 3.5, z: 3.5 - rank, file, rank };
}

// Cases accessibles pour chaque pièce, sur un échiquier où seules nos pièces bloquent.
function legalMoves(type, square, occupied) {
    const { file, rank } = squareToPosition(square);
    const inside = (f, r) => f >= 0 && f < 8 && r >= 0 && r < 8;
    const key = (f, r) => `${String.fromCharCode(97 + f)}${r + 1}`;
    const moves = [];
    const ray = (df, dr) => {
        let f = file + df;
        let r = rank + dr;
        while (inside(f, r) && !occupied.has(key(f, r))) {
            moves.push(key(f, r));
            f += df;
            r += dr;
        }
    };
    const steps = (list) => list.forEach(([df, dr]) => {
        const f = file + df;
        const r = rank + dr;
        if (inside(f, r) && !occupied.has(key(f, r))) moves.push(key(f, r));
    });
    const straight = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const diagonal = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

    if (type === 'rook') straight.forEach(([a, b]) => ray(a, b));
    if (type === 'bishop') diagonal.forEach(([a, b]) => ray(a, b));
    if (type === 'queen') [...straight, ...diagonal].forEach(([a, b]) => ray(a, b));
    if (type === 'king') steps([...straight, ...diagonal]);
    if (type === 'knight') steps([[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]]);
    if (type === 'pawn') steps(rank === 1 ? [[0, 1], [0, 2]] : [[0, 1]]);
    return moves;
}

function lathe(THREE, profile, material) {
    const points = profile.map(([radius, height]) => new THREE.Vector2(radius, height));
    return new THREE.Mesh(new THREE.LatheGeometry(points, 40), material);
}

function sphere(THREE, radius, y, material, scaleY = 1) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 24, 16), material);
    mesh.position.y = y;
    mesh.scale.y = scaleY;
    return mesh;
}

function box(THREE, [w, h, d], [x, y, z], material) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    return mesh;
}

function buildPiece(THREE, type, material) {
    const group = new THREE.Group();
    const add = (mesh) => group.add(mesh);

    if (type === 'pawn') {
        add(lathe(THREE, [[0, 0], [0.34, 0], [0.34, 0.07], [0.28, 0.12], [0.18, 0.2], [0.13, 0.42], [0.2, 0.46], [0.2, 0.5], [0.1, 0.53], [0, 0.53]], material));
        add(sphere(THREE, 0.17, 0.66, material));
    }
    if (type === 'rook') {
        add(lathe(THREE, [[0, 0], [0.38, 0], [0.38, 0.08], [0.31, 0.14], [0.24, 0.24], [0.22, 0.66], [0.3, 0.7], [0.3, 0.9], [0, 0.9]], material));
        for (let i = 0; i < 4; i += 1) {
            const angle = (i * Math.PI) / 2 + Math.PI / 4;
            add(box(THREE, [0.13, 0.14, 0.13], [Math.cos(angle) * 0.2, 0.97, Math.sin(angle) * 0.2], material));
        }
    }
    if (type === 'bishop') {
        add(lathe(THREE, [[0, 0], [0.36, 0], [0.36, 0.07], [0.3, 0.13], [0.18, 0.26], [0.13, 0.64], [0.22, 0.68], [0.22, 0.72], [0.12, 0.74], [0, 0.74]], material));
        add(sphere(THREE, 0.17, 0.92, material, 1.35));
        add(sphere(THREE, 0.05, 1.17, material));
    }
    if (type === 'queen') {
        add(lathe(THREE, [[0, 0], [0.4, 0], [0.4, 0.08], [0.33, 0.14], [0.2, 0.3], [0.14, 0.84], [0.26, 0.9], [0.26, 0.94], [0.17, 0.97], [0.25, 1.14], [0, 1.14]], material));
        for (let i = 0; i < 8; i += 1) {
            const angle = (i * Math.PI) / 4;
            const bead = sphere(THREE, 0.05, 1.16, material);
            bead.position.x = Math.cos(angle) * 0.22;
            bead.position.z = Math.sin(angle) * 0.22;
            add(bead);
        }
        add(sphere(THREE, 0.08, 1.24, material));
    }
    if (type === 'king') {
        add(lathe(THREE, [[0, 0], [0.4, 0], [0.4, 0.08], [0.33, 0.14], [0.2, 0.3], [0.15, 0.88], [0.27, 0.94], [0.27, 0.98], [0.17, 1.01], [0.22, 1.16], [0, 1.16]], material));
        add(box(THREE, [0.08, 0.32, 0.08], [0, 1.32, 0], material));
        add(box(THREE, [0.24, 0.08, 0.08], [0, 1.36, 0], material));
    }
    if (type === 'knight') {
        add(lathe(THREE, [[0, 0], [0.37, 0], [0.37, 0.07], [0.3, 0.13], [0.26, 0.2], [0.24, 0.28], [0, 0.28]], material));
        const outline = [[-0.22, 0], [0.2, 0], [0.12, 0.25], [0.16, 0.42], [0.34, 0.52], [0.36, 0.62], [0.2, 0.78], [0.06, 0.86], [0.02, 0.95], [-0.06, 0.84], [-0.18, 0.74], [-0.24, 0.5]];
        const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
        const head = new THREE.Mesh(
            new THREE.ExtrudeGeometry(shape, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 }),
            material,
        );
        head.position.set(0, 0.26, -0.11);
        add(head);
    }

    group.traverse((child) => {
        if (child.isMesh) {
            child.castShadow = true;
            child.receiveShadow = true;
        }
    });
    return group;
}

function buildBoard(THREE, scene) {
    const light = new THREE.MeshStandardMaterial({ color: COLORS.lightSquare, roughness: 0.85 });
    const dark = new THREE.MeshStandardMaterial({ color: COLORS.darkSquare, roughness: 0.85 });
    const squareGeometry = new THREE.BoxGeometry(1, 0.1, 1);
    for (let file = 0; file < 8; file += 1) {
        for (let rank = 0; rank < 8; rank += 1) {
            const square = new THREE.Mesh(squareGeometry, (file + rank) % 2 === 0 ? dark : light);
            square.position.set(file - 3.5, 0, 3.5 - rank);
            square.receiveShadow = true;
            scene.add(square);
        }
    }
    const frame = new THREE.Mesh(
        new THREE.BoxGeometry(8.6, 0.16, 8.6),
        new THREE.MeshStandardMaterial({ color: COLORS.frame, roughness: 0.6 }),
    );
    frame.position.y = -0.04;
    frame.receiveShadow = true;
    scene.add(frame);
}

async function start() {
    const stage = document.getElementById('chessStage');
    const canvas = document.getElementById('chessCanvas');
    const cards = [...document.querySelectorAll('.chess-card')];
    if (!stage || !canvas || cards.length === 0) return;

    let THREE;
    try {
        THREE = await import(THREE_URL);
    } catch (error) {
        console.warn('Échiquier 3D indisponible (Three.js non chargé) :', error);
        stage.classList.add('chess-stage--off');
        return;
    }

    let renderer;
    try {
        renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    } catch (error) {
        console.warn('Échiquier 3D indisponible (WebGL) :', error);
        stage.classList.add('chess-stage--off');
        return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);

    scene.add(new THREE.HemisphereLight(0xffffff, 0xb9c4d8, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(-4, 9, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -6;
    sun.shadow.camera.right = 6;
    sun.shadow.camera.top = 6;
    sun.shadow.camera.bottom = -6;
    sun.shadow.bias = -0.0005;
    scene.add(sun);

    buildBoard(THREE, scene);

    const occupied = new Set(cards.map((card) => card.dataset.square));
    const pieces = cards.map((card, index) => {
        const material = new THREE.MeshStandardMaterial({ color: COLORS.piece, roughness: 0.42, metalness: 0.08, emissive: COLORS.selected, emissiveIntensity: 0 });
        const group = buildPiece(THREE, card.dataset.type, material);
        const { x, z } = squareToPosition(card.dataset.square);
        group.position.set(x, 0.05, z);
        group.userData = { index, material, baseY: 0.05, lift: 0 };
        scene.add(group);
        return group;
    });

    // Pastilles qui montrent les déplacements possibles de la pièce choisie.
    const moveMaterial = new THREE.MeshBasicMaterial({ color: COLORS.move, transparent: true, opacity: 0.45 });
    const moveGeometry = new THREE.CircleGeometry(0.16, 32);
    const moveDots = Array.from({ length: 28 }, () => {
        const dot = new THREE.Mesh(moveGeometry, moveMaterial);
        dot.rotation.x = -Math.PI / 2;
        dot.visible = false;
        scene.add(dot);
        return dot;
    });

    const cameraTarget = new THREE.Vector3(...OVERVIEW.target);
    const cameraGoal = new THREE.Vector3(...OVERVIEW.position);
    const lookGoal = new THREE.Vector3(...OVERVIEW.target);
    camera.position.copy(cameraGoal);
    camera.lookAt(cameraTarget);

    let selected = -1;
    let hovered = -1;

    function select(index) {
        selected = index;
        const card = cards[index];
        const { x, z } = squareToPosition(card.dataset.square);
        lookGoal.set(x * 0.6, 0.6, z * 0.6 + 0.3);
        cameraGoal.set(x + x * FOCUS_OFFSET.xFactor, FOCUS_OFFSET.y, z + FOCUS_OFFSET.z);

        const moves = legalMoves(card.dataset.type, card.dataset.square, occupied);
        moveDots.forEach((dot, i) => {
            const square = moves[i];
            dot.visible = Boolean(square);
            if (square) {
                const pos = squareToPosition(square);
                dot.position.set(pos.x, 0.056, pos.z);
            }
        });
    }

    window.addEventListener('chess:show', (event) => select(event.detail.index));

    function resize() {
        const { clientWidth, clientHeight } = stage;
        if (clientWidth === 0 || clientHeight === 0) return;
        renderer.setSize(clientWidth, clientHeight, false);
        camera.aspect = clientWidth / clientHeight;
        // Sur un écran étroit, on recule un peu pour garder l'échiquier en entier.
        camera.fov = camera.aspect < 1 ? 50 : 38;
        camera.updateProjectionMatrix();
    }
    new ResizeObserver(resize).observe(stage);
    resize();

    // Survol et clic sur les pièces.
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    function pieceAt(event) {
        const rect = canvas.getBoundingClientRect();
        pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hit = raycaster.intersectObjects(pieces, true)[0];
        if (!hit) return -1;
        let node = hit.object;
        while (node && node.userData.index === undefined) node = node.parent;
        return node ? node.userData.index : -1;
    }
    canvas.addEventListener('pointermove', (event) => {
        hovered = pieceAt(event);
        canvas.style.cursor = hovered >= 0 ? 'pointer' : 'default';
    });
    canvas.addEventListener('pointerleave', () => { hovered = -1; });
    canvas.addEventListener('click', (event) => {
        const index = pieceAt(event);
        if (index >= 0) window.dispatchEvent(new CustomEvent('chess:select', { detail: { index } }));
    });

    // Ne dessine que quand l'échiquier est visible.
    let onScreen = true;
    new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; }).observe(stage);

    const clock = new THREE.Clock();
    function frame() {
        requestAnimationFrame(frame);
        const dt = Math.min(clock.getDelta(), 0.1);
        if (!onScreen) return;
        const ease = reduceMotion ? 1 : 1 - Math.pow(0.02, dt);

        camera.position.lerp(cameraGoal, ease);
        cameraTarget.lerp(lookGoal, ease);
        camera.lookAt(cameraTarget);

        pieces.forEach((piece) => {
            const { index, material, baseY } = piece.userData;
            const goal = index === selected ? LIFT_SELECTED : index === hovered ? LIFT_HOVER : 0;
            piece.userData.lift += (goal - piece.userData.lift) * ease;
            piece.position.y = baseY + piece.userData.lift;
            const glow = index === selected ? 0.45 : 0;
            material.emissiveIntensity += (glow - material.emissiveIntensity) * ease;
        });

        renderer.render(scene, camera);
    }

    stage.classList.add('chess-stage--ready');
    frame();
    // Un seul mouvement d'ouverture : de la vue d'ensemble vers la pièce affichée.
    setTimeout(() => select(window.chessState ? window.chessState.current : 0), reduceMotion ? 0 : 500);
}

start();
