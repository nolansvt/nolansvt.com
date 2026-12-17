// La pièce : sol, murs, fenêtre, table et quelques objets posés dessus.
import * as THREE from 'three';

const COLORS = {
    wall: 0xe4e9f0,
    floor: 0xb89470,
    rug: 0x2c3b58,
    table: 0x5a3e2c,
    windowFrame: 0xf7f8fa,
    windowGlass: 0xdcebff,
    mug: 0x0f8f82,
    laptop: 0xc9ced6,
    clock: 0x1d2433,
    lampMetal: 0x1d2433,
    plantPot: 0xd9d3ca,
    plant: 0x3f7f5a,
};

export const TABLE_TOP_Y = 0;
const TABLE = { width: 24, depth: 15, thickness: 0.6, height: 13 };
const FLOOR_Y = TABLE_TOP_Y - TABLE.height;

// Texture dessinée à la volée : lames de parquet ou veinage du bois.
function woodTexture(base, { planks = 0, streaks = 60, size = 512 } = {}) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = `#${base.toString(16).padStart(6, '0')}`;
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < streaks; i += 1) {
        ctx.strokeStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${0.03 + Math.random() * 0.05})`;
        ctx.lineWidth = 1 + Math.random() * 3;
        const y = Math.random() * size;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(size / 3, y + 6 - Math.random() * 12, (2 * size) / 3, y + 6 - Math.random() * 12, size, y);
        ctx.stroke();
    }
    for (let i = 1; i < planks; i += 1) {
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        ctx.fillRect(0, (i * size) / planks, size, 2);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 4;
    return texture;
}

// Écran de l'ordinateur portable : quelques lignes de code.
function codeTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 320;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#142039';
    ctx.fillRect(0, 0, 512, 320);
    const lines = [
        ['#8fa8ff', 'def analyser_partie(pgn):'],
        ['#e6e9f0', '    partie = lire_pgn(pgn)'],
        ['#e6e9f0', '    for coup in partie.coups:'],
        ['#7fd6c9', '        score = stockfish.evaluer(coup)'],
        ['#e6e9f0', '        if score.perte > 150:'],
        ['#ffcf8a', '            erreurs.append(coup)'],
        ['#e6e9f0', '    return expliquer(erreurs)'],
    ];
    ctx.font = '20px Menlo, monospace';
    lines.forEach(([color, text], i) => {
        ctx.fillStyle = color;
        ctx.fillText(text, 24, 44 + i * 36);
    });
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
}

function mesh(geometry, material, { cast = true, receive = true } = {}) {
    const m = new THREE.Mesh(geometry, material);
    m.castShadow = cast;
    m.receiveShadow = receive;
    return m;
}

const standard = (color, roughness = 0.7, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });

function buildTable() {
    const group = new THREE.Group();
    const wood = woodTexture(COLORS.table, { streaks: 90 });
    wood.repeat.set(1, 1);
    const material = new THREE.MeshPhysicalMaterial({ map: wood, roughness: 0.45, clearcoat: 0.6, clearcoatRoughness: 0.3 });
    const top = mesh(new THREE.BoxGeometry(TABLE.width, TABLE.thickness, TABLE.depth), material);
    top.position.y = TABLE_TOP_Y - TABLE.thickness / 2;
    group.add(top);
    const legHeight = TABLE.height - TABLE.thickness;
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
        const leg = mesh(new THREE.BoxGeometry(0.8, legHeight, 0.8), material);
        leg.position.set(sx * (TABLE.width / 2 - 1.2), FLOOR_Y + legHeight / 2, sz * (TABLE.depth / 2 - 1.2));
        group.add(leg);
    });
    return group;
}

function buildRoom() {
    const group = new THREE.Group();
    const floorTexture = woodTexture(COLORS.floor, { planks: 6, streaks: 120 });
    floorTexture.repeat.set(5, 5);
    const floor = mesh(new THREE.PlaneGeometry(120, 120), standard(0xffffff, 0.8, { map: floorTexture }), { cast: false });
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = FLOOR_Y;
    group.add(floor);

    const rug = mesh(new THREE.PlaneGeometry(34, 24), standard(COLORS.rug, 0.95), { cast: false });
    rug.rotation.x = -Math.PI / 2;
    rug.position.y = FLOOR_Y + 0.02;
    group.add(rug);

    const wallMaterial = standard(COLORS.wall, 0.95);
    const backWall = mesh(new THREE.PlaneGeometry(120, 60), wallMaterial, { cast: false });
    backWall.position.set(0, FLOOR_Y + 30, -24);
    group.add(backWall);
    const sideWall = mesh(new THREE.PlaneGeometry(120, 60), wallMaterial, { cast: false });
    sideWall.rotation.y = Math.PI / 2;
    sideWall.position.set(-30, FLOOR_Y + 30, 0);
    group.add(sideWall);

    // Fenêtre sur le mur du fond.
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(16, 14), new THREE.MeshBasicMaterial({ color: COLORS.windowGlass }));
    glass.position.set(-8, TABLE_TOP_Y + 9, -23.9);
    group.add(glass);
    const frameMaterial = standard(COLORS.windowFrame, 0.6);
    [[16.8, 0.6, 0, 7], [16.8, 0.6, 0, -7], [0.6, 14.6, -8.1, 0], [0.6, 14.6, 8.1, 0], [0.4, 14, 0, 0], [16, 0.4, 0, 0]]
        .forEach(([w, h, x, y]) => {
            const bar = mesh(new THREE.BoxGeometry(w, h, 0.5), frameMaterial);
            bar.position.set(-8 + x, TABLE_TOP_Y + 9 + y, -23.7);
            group.add(bar);
        });
    const sill = mesh(new THREE.BoxGeometry(18, 0.5, 1.6), frameMaterial);
    sill.position.set(-8, TABLE_TOP_Y + 1.8, -23.2);
    group.add(sill);

    // Plante dans le coin.
    const pot = mesh(new THREE.CylinderGeometry(2, 1.6, 4, 24), standard(COLORS.plantPot, 0.8));
    pot.position.set(-24, FLOOR_Y + 2, -18);
    group.add(pot);
    const leaves = standard(COLORS.plant, 0.8);
    for (let i = 0; i < 9; i += 1) {
        const leaf = mesh(new THREE.SphereGeometry(1.6 + Math.random(), 12, 10), leaves);
        leaf.position.set(-24 + (Math.random() - 0.5) * 3.5, FLOOR_Y + 5.5 + Math.random() * 5, -18 + (Math.random() - 0.5) * 3.5);
        group.add(leaf);
    }
    return group;
}

function buildProps() {
    const group = new THREE.Group();

    // Ordinateur portable avec du code à l'écran.
    const laptop = new THREE.Group();
    const shell = standard(COLORS.laptop, 0.35, { metalness: 0.4 });
    const base = mesh(new THREE.BoxGeometry(5, 0.22, 3.4), shell);
    base.position.y = 0.11;
    laptop.add(base);
    const lid = new THREE.Group();
    lid.position.set(0, 0.22, -1.7);
    lid.rotation.x = -0.32;
    const lidShell = mesh(new THREE.BoxGeometry(5, 3.3, 0.14), shell);
    lidShell.position.y = 1.65;
    lid.add(lidShell);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.9), new THREE.MeshBasicMaterial({ map: codeTexture() }));
    screen.position.set(0, 1.65, 0.08);
    lid.add(screen);
    laptop.add(lid);
    laptop.position.set(-8, TABLE_TOP_Y, -3.2);
    laptop.rotation.y = 0.45;
    group.add(laptop);

    // Pendule d'échecs.
    const clock = new THREE.Group();
    const body = mesh(new THREE.BoxGeometry(3.2, 1.5, 1.3), standard(COLORS.clock, 0.4));
    body.position.y = 0.75;
    clock.add(body);
    [-0.8, 0.8].forEach((x, i) => {
        const face = new THREE.Mesh(new THREE.CircleGeometry(0.48, 32), standard(0xf4f2ee, 0.5));
        face.position.set(x, 0.8, 0.66);
        clock.add(face);
        const button = mesh(new THREE.CylinderGeometry(0.18, 0.18, i === 0 ? 0.35 : 0.15, 16), standard(0x2450e6, 0.4));
        button.position.set(x, 1.5 + (i === 0 ? 0.17 : 0.07), 0);
        clock.add(button);
    });
    clock.position.set(7.6, TABLE_TOP_Y, 0.6);
    clock.rotation.y = -Math.PI / 2 + 0.2;
    group.add(clock);

    // Tasse.
    const cupMaterial = standard(COLORS.mug, 0.35);
    const cup = mesh(new THREE.CylinderGeometry(0.75, 0.65, 1.6, 28, 1, true), cupMaterial);
    cup.material.side = THREE.DoubleSide;
    cup.position.set(-7.4, TABLE_TOP_Y + 0.8, 4.2);
    group.add(cup);
    const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.7, 28), standard(0x3a2418, 0.3));
    coffee.rotation.x = -Math.PI / 2;
    coffee.position.set(-7.4, TABLE_TOP_Y + 1.35, 4.2);
    group.add(coffee);
    const cupBottom = new THREE.Mesh(new THREE.CircleGeometry(0.65, 28), cupMaterial);
    cupBottom.rotation.x = -Math.PI / 2;
    cupBottom.position.set(-7.4, TABLE_TOP_Y + 0.02, 4.2);
    group.add(cupBottom);
    const handle = mesh(new THREE.TorusGeometry(0.42, 0.11, 10, 24, Math.PI), cupMaterial);
    handle.rotation.z = -Math.PI / 2;
    handle.position.set(-6.6, TABLE_TOP_Y + 0.85, 4.2);
    group.add(handle);

    // Lampe de bureau, avec sa lumière chaude.
    const lamp = new THREE.Group();
    const metal = standard(COLORS.lampMetal, 0.35, { metalness: 0.5 });
    const foot = mesh(new THREE.CylinderGeometry(1, 1.1, 0.3, 28), metal);
    foot.position.y = 0.15;
    lamp.add(foot);
    const arm = mesh(new THREE.CylinderGeometry(0.1, 0.1, 6, 12), metal);
    arm.position.set(0.6, 3, 0);
    arm.rotation.z = -0.2;
    lamp.add(arm);
    const shade = mesh(new THREE.ConeGeometry(1.2, 1.8, 28, 1, true), metal);
    shade.material.side = THREE.DoubleSide;
    shade.position.set(1.6, 5.9, 0.6);
    shade.rotation.set(0.35, 0, -0.75);
    lamp.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff1d6 }));
    bulb.position.set(1.85, 5.5, 0.75);
    lamp.add(bulb);
    const glow = new THREE.PointLight(0xffd9a6, 40, 26, 1.6);
    glow.position.copy(bulb.position);
    lamp.add(glow);
    lamp.position.set(8.6, TABLE_TOP_Y, -4.8);
    lamp.rotation.y = 2.4;
    group.add(lamp);

    return group;
}

function buildLights(scene) {
    scene.add(new THREE.HemisphereLight(0xf3f6ff, 0x8d7660, 0.45));

    // Lumière du jour qui entre par la fenêtre.
    const sun = new THREE.DirectionalLight(0xfff3e2, 2.4);
    sun.position.set(-14, 26, -16);
    sun.target.position.set(0, 0, 2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.radius = 6;
    Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 80 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    scene.add(sun, sun.target);

    const fill = new THREE.DirectionalLight(0xdfe6ff, 0.35);
    fill.position.set(12, 14, 20);
    scene.add(fill);
}

export function buildRoomScene(scene) {
    scene.background = new THREE.Color(COLORS.wall);
    scene.fog = new THREE.Fog(COLORS.wall, 55, 110);
    scene.add(buildRoom(), buildTable(), buildProps());
    buildLights(scene);
}
