// La pièce : sol, murs, fenêtre, table et objets posés dessus, avec leurs lumières.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { WOODS, woodTextures, floorTextures, plasterTextures } from './textures.js';

export const TABLE_TOP_Y = 0;
const TABLE = { width: 24, depth: 15, thickness: 0.8, height: 13 };
const FLOOR_Y = TABLE_TOP_Y - TABLE.height;
const WALL_COLOR = 0xe6e8ea;
const WINDOW = { x: -8, y: TABLE_TOP_Y + 9, z: -23.9, width: 16, height: 14 };
const LAMP = { base: [9.6, 0, -5.2], joint: [9.2, 6.2, -4.6], head: [6.4, 7.4, -2.6], aim: [1.2, 0, 0.8] };

const vec = (array) => new THREE.Vector3(...array);

function mesh(geometry, material, { cast = true, receive = true } = {}) {
    const m = new THREE.Mesh(geometry, material);
    m.castShadow = cast;
    m.receiveShadow = receive;
    return m;
}

const physical = (options) => new THREE.MeshPhysicalMaterial(options);

// Cylindre tendu entre deux points (bras de lampe).
function rod(from, to, radius, material) {
    const direction = new THREE.Vector3().subVectors(to, from);
    const m = mesh(new THREE.CylinderGeometry(radius, radius, direction.length(), 20), material);
    m.position.copy(from).addScaledVector(direction, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    return m;
}

// ---------- Pièce ----------
function buildRoom() {
    const group = new THREE.Group();

    const floor = floorTextures();
    [floor.map, floor.bumpMap].forEach((t) => t.repeat.set(4, 4));
    const floorMesh = mesh(new THREE.PlaneGeometry(120, 120),
        physical({ map: floor.map, bumpMap: floor.bumpMap, bumpScale: 1.5, roughness: 0.55, clearcoat: 0.25, clearcoatRoughness: 0.4 }),
        { cast: false });
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = FLOOR_Y;
    group.add(floorMesh);

    const wool = plasterTextures({ seed: 7 });
    wool.repeat.set(20, 14);
    const rug = mesh(new RoundedBoxGeometry(34, 0.25, 24, 2, 0.1),
        new THREE.MeshStandardMaterial({ color: 0x2b3a57, roughness: 1, bumpMap: wool, bumpScale: 3 }), { cast: false });
    rug.position.y = FLOOR_Y + 0.12;
    group.add(rug);

    const plaster = plasterTextures();
    const wallMaterial = new THREE.MeshStandardMaterial({ color: WALL_COLOR, roughness: 0.95, bumpMap: plaster, bumpScale: 0.6 });
    const backWall = mesh(new THREE.PlaneGeometry(120, 60), wallMaterial, { cast: false });
    backWall.position.set(0, FLOOR_Y + 30, -24);
    const sideWall = mesh(new THREE.PlaneGeometry(120, 60), wallMaterial, { cast: false });
    sideWall.rotation.y = Math.PI / 2;
    sideWall.position.set(-30, FLOOR_Y + 30, 0);
    group.add(backWall, sideWall);

    // Plinthes.
    const trim = new THREE.MeshStandardMaterial({ color: 0xf4f4f1, roughness: 0.5 });
    const backTrim = mesh(new THREE.BoxGeometry(120, 1.4, 0.3), trim);
    backTrim.position.set(0, FLOOR_Y + 0.7, -23.85);
    const sideTrim = mesh(new THREE.BoxGeometry(0.3, 1.4, 120), trim);
    sideTrim.position.set(-29.85, FLOOR_Y + 0.7, 0);
    group.add(backTrim, sideTrim);

    group.add(buildWindow(), buildPlant());
    return group;
}

function buildWindow() {
    const group = new THREE.Group();
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(WINDOW.width, WINDOW.height),
        new THREE.MeshBasicMaterial({ color: 0xf2f7ff }));
    sky.position.set(WINDOW.x, WINDOW.y, WINDOW.z - 0.4);
    group.add(sky);
    const frame = new THREE.MeshStandardMaterial({ color: 0xf7f7f5, roughness: 0.45 });
    const bars = [
        [WINDOW.width + 1, 0.7, 0, WINDOW.height / 2], [WINDOW.width + 1, 0.7, 0, -WINDOW.height / 2],
        [0.7, WINDOW.height + 1, -WINDOW.width / 2, 0], [0.7, WINDOW.height + 1, WINDOW.width / 2, 0],
        [0.35, WINDOW.height, 0, 0], [WINDOW.width, 0.35, 0, 0],
    ];
    bars.forEach(([w, h, x, y]) => {
        const bar = mesh(new RoundedBoxGeometry(w, h, 0.6, 2, 0.08), frame);
        bar.position.set(WINDOW.x + x, WINDOW.y + y, WINDOW.z + 0.1);
        group.add(bar);
    });
    const sill = mesh(new RoundedBoxGeometry(WINDOW.width + 3, 0.5, 2, 2, 0.12), frame);
    sill.position.set(WINDOW.x, WINDOW.y - WINDOW.height / 2 - 0.6, WINDOW.z + 0.9);
    group.add(sill);
    return group;
}

function buildPlant() {
    const group = new THREE.Group();
    const pot = mesh(new THREE.CylinderGeometry(2.1, 1.6, 4.2, 40),
        physical({ color: 0xd8d2c8, roughness: 0.35, clearcoat: 0.6 }));
    pot.position.set(-24, FLOOR_Y + 2.1, -18);
    group.add(pot);
    const leafMaterial = new THREE.MeshStandardMaterial({ color: 0x3d7650, roughness: 0.6, side: THREE.DoubleSide });
    for (let i = 0; i < 26; i += 1) {
        const leaf = mesh(new THREE.SphereGeometry(1, 16, 10), leafMaterial);
        const angle = (i / 26) * Math.PI * 2 * 3.1;
        const height = 4 + (i / 26) * 8;
        leaf.scale.set(0.5, 0.06, 1.6);
        leaf.position.set(-24 + Math.cos(angle) * 1.4, FLOOR_Y + height, -18 + Math.sin(angle) * 1.4);
        leaf.rotation.set(0.5, -angle, 0.4);
        group.add(leaf);
    }
    return group;
}

// ---------- Table ----------
function buildTable() {
    const group = new THREE.Group();
    const oak = woodTextures(WOODS.oak, { size: 1024, seed: 5 });
    const material = physical({ map: oak.map, bumpMap: oak.bumpMap, bumpScale: 1.2, roughness: 0.5, clearcoat: 0.55, clearcoatRoughness: 0.28 });
    const top = mesh(new RoundedBoxGeometry(TABLE.width, TABLE.thickness, TABLE.depth, 4, 0.25), material);
    top.position.y = TABLE_TOP_Y - TABLE.thickness / 2;
    group.add(top);

    const apronY = TABLE_TOP_Y - TABLE.thickness - 0.8;
    [[TABLE.width - 3, 1.6, 0.5, 0, TABLE.depth / 2 - 1.4], [TABLE.width - 3, 1.6, 0.5, 0, -TABLE.depth / 2 + 1.4],
        [0.5, 1.6, TABLE.depth - 3, TABLE.width / 2 - 1.4, 0], [0.5, 1.6, TABLE.depth - 3, -TABLE.width / 2 + 1.4, 0]]
        .forEach(([w, h, d, x, z]) => {
            const apron = mesh(new RoundedBoxGeometry(w, h, d, 2, 0.08), material);
            apron.position.set(x, apronY, z);
            group.add(apron);
        });

    const legHeight = TABLE.height - TABLE.thickness;
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
        const leg = mesh(new THREE.CylinderGeometry(0.45, 0.3, legHeight, 4, 1), material);
        leg.rotation.y = Math.PI / 4;
        leg.position.set(sx * (TABLE.width / 2 - 1.4), FLOOR_Y + legHeight / 2, sz * (TABLE.depth / 2 - 1.4));
        group.add(leg);
    });
    return group;
}

// ---------- Objets sur la table ----------
function codeTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 640;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#10182b';
    ctx.fillRect(0, 0, 1024, 640);
    const lines = [
        ['#8fa8ff', 'def analyser_partie(pgn):'],
        ['#d9deea', '    partie = lire_pgn(pgn)'],
        ['#d9deea', '    for coup in partie.coups:'],
        ['#7fd6c9', '        score = stockfish.evaluer(coup)'],
        ['#d9deea', '        if score.perte > 150:'],
        ['#ffcf8a', '            erreurs.append(coup)'],
        ['#d9deea', '    return expliquer(erreurs)'],
    ];
    ctx.font = '38px Menlo, monospace';
    lines.forEach(([color, text], i) => {
        ctx.fillStyle = color;
        ctx.fillText(text, 48, 90 + i * 72);
    });
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    return texture;
}

function buildLaptop() {
    const laptop = new THREE.Group();
    const aluminium = physical({ color: 0xc8ccd2, metalness: 0.85, roughness: 0.32 });
    const base = mesh(new RoundedBoxGeometry(5.2, 0.24, 3.5, 3, 0.1), aluminium);
    base.position.y = 0.12;
    const keyboard = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.6), new THREE.MeshStandardMaterial({ color: 0x1b1f27, roughness: 0.7 }));
    keyboard.rotation.x = -Math.PI / 2;
    keyboard.position.set(0, 0.245, -0.5);
    const trackpad = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1), physical({ color: 0xb9bec6, metalness: 0.6, roughness: 0.2 }));
    trackpad.rotation.x = -Math.PI / 2;
    trackpad.position.set(0, 0.245, 1);
    laptop.add(base, keyboard, trackpad);

    const lid = new THREE.Group();
    lid.position.set(0, 0.24, -1.72);
    lid.rotation.x = -0.3;
    const lidShell = mesh(new RoundedBoxGeometry(5.2, 3.4, 0.14, 3, 0.06), aluminium);
    lidShell.position.y = 1.7;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 3.0),
        new THREE.MeshStandardMaterial({ map: codeTexture(), emissive: 0xffffff, emissiveMap: codeTexture(), emissiveIntensity: 0.9, roughness: 0.15 }));
    screen.position.set(0, 1.72, 0.075);
    lid.add(lidShell, screen);
    laptop.add(lid);
    laptop.position.set(-8, TABLE_TOP_Y, -3.4);
    laptop.rotation.y = 0.45;
    return laptop;
}

function buildClock() {
    const clock = new THREE.Group();
    const walnut = woodTextures(WOODS.darkWalnut, { size: 256, seed: 31 });
    const body = mesh(new RoundedBoxGeometry(3.4, 1.7, 1.4, 3, 0.18),
        physical({ map: walnut.map, bumpMap: walnut.bumpMap, roughness: 0.4, clearcoat: 0.8, clearcoatRoughness: 0.15 }));
    body.position.y = 0.85;
    clock.add(body);
    const brass = physical({ color: 0xc9a45c, metalness: 1, roughness: 0.25 });
    const faceMaterial = new THREE.MeshStandardMaterial({ color: 0xf6f3ea, roughness: 0.4 });
    const handMaterial = new THREE.MeshStandardMaterial({ color: 0x1b1b1b });
    [-0.85, 0.85].forEach((x, i) => {
        const bezel = mesh(new THREE.TorusGeometry(0.55, 0.06, 12, 40), brass);
        bezel.position.set(x, 0.9, 0.72);
        const face = new THREE.Mesh(new THREE.CircleGeometry(0.55, 40), faceMaterial);
        face.position.set(x, 0.9, 0.71);
        const hand = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.42, 0.02), handMaterial);
        hand.position.set(x, 1.05, 0.73);
        hand.rotation.z = i === 0 ? -0.9 : 0.5;
        const button = mesh(new THREE.CylinderGeometry(0.17, 0.2, i === 0 ? 0.36 : 0.16, 24), brass);
        button.position.set(x, 1.7 + (i === 0 ? 0.18 : 0.08), 0);
        clock.add(bezel, face, hand, button);
    });
    clock.position.set(8, TABLE_TOP_Y, 1.4);
    clock.rotation.y = -Math.PI / 2 + 0.25;
    return clock;
}

function buildMug() {
    const group = new THREE.Group();
    const ceramic = physical({ color: 0x0f8f82, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide });
    const profile = [[0, 0], [0.62, 0], [0.7, 0.06], [0.72, 0.3], [0.76, 1.55], [0.7, 1.6], [0.66, 1.55], [0.62, 0.32], [0.5, 0.2], [0, 0.2]]
        .map(([x, y]) => new THREE.Vector2(x, y));
    const cup = mesh(new THREE.LatheGeometry(profile, 48), ceramic);
    const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.66, 40), physical({ color: 0x2a170d, roughness: 0.1, clearcoat: 1 }));
    coffee.rotation.x = -Math.PI / 2;
    coffee.position.y = 1.3;
    const handle = mesh(new THREE.TorusGeometry(0.42, 0.1, 14, 32, Math.PI), ceramic);
    handle.rotation.z = -Math.PI / 2;
    handle.position.set(0.74, 0.85, 0);
    group.add(cup, coffee, handle);
    group.position.set(-7.6, TABLE_TOP_Y, 4.2);
    group.rotation.y = -0.6;
    return group;
}

function buildBooks() {
    const group = new THREE.Group();
    const pages = new THREE.MeshStandardMaterial({ color: 0xf1ece0, roughness: 0.9 });
    [[0x203a63, 0], [0x8c2f2f, 0.55], [0x1f6b5f, 1.05]].forEach(([color, y], i) => {
        const cover = mesh(new RoundedBoxGeometry(4.2, 0.5, 3, 2, 0.06), new THREE.MeshStandardMaterial({ color, roughness: 0.6 }));
        const block = mesh(new THREE.BoxGeometry(4.0, 0.42, 2.8), pages);
        block.position.x = 0.12;
        const book = new THREE.Group();
        book.add(cover, block);
        book.position.y = 0.25 + y;
        book.rotation.y = (i - 1) * 0.12;
        group.add(book);
    });
    group.position.set(-2.4, TABLE_TOP_Y, -5.9);
    group.rotation.y = 0.2;
    return group;
}

function buildLamp(scene) {
    const group = new THREE.Group();
    const metal = physical({ color: 0x1c2230, metalness: 0.7, roughness: 0.35, clearcoat: 0.5 });
    const base = vec(LAMP.base);
    const joint = vec(LAMP.joint);
    const head = vec(LAMP.head);
    const aim = vec(LAMP.aim);

    const foot = mesh(new THREE.CylinderGeometry(1.2, 1.3, 0.35, 40), metal);
    foot.position.copy(base).setY(0.18);
    group.add(foot, rod(base.clone().setY(0.3), joint, 0.12, metal), rod(joint, head, 0.11, metal));
    const knuckle = mesh(new THREE.SphereGeometry(0.24, 20, 16), metal);
    knuckle.position.copy(joint);
    group.add(knuckle);

    const direction = new THREE.Vector3().subVectors(aim, head).normalize();
    const shadeGeometry = new THREE.CylinderGeometry(0.45, 1.35, 1.9, 40, 1, true);
    const shade = mesh(shadeGeometry, physical({ color: 0x1c2230, metalness: 0.6, roughness: 0.3, side: THREE.DoubleSide }));
    shade.position.copy(head).addScaledVector(direction, 0.7);
    shade.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), direction);
    group.add(shade);

    const bulbPosition = head.clone().addScaledVector(direction, 0.9);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.38, 24, 16),
        new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffe2b5, emissiveIntensity: 6 }));
    bulb.position.copy(bulbPosition);
    group.add(bulb);

    // Lumière chaude de la lampe, qui projette sa propre ombre.
    const spot = new THREE.SpotLight(0xffd29a, 260, 40, 0.62, 0.85, 1.6);
    spot.position.copy(head.clone().addScaledVector(direction, 1.1));
    spot.target.position.copy(aim);
    spot.castShadow = true;
    spot.shadow.mapSize.set(1024, 1024);
    spot.shadow.bias = -0.0004;
    spot.shadow.normalBias = 0.03;
    spot.shadow.radius = 6;
    spot.shadow.camera.near = 0.5;
    spot.shadow.camera.far = 30;
    scene.add(spot, spot.target);
    return group;
}

// ---------- Lumières ----------
function buildLights(scene) {
    scene.add(new THREE.HemisphereLight(0xeef3ff, 0x6e5a46, 0.3));

    // Lumière douce du ciel, qui entre par toute la surface de la fenêtre.
    RectAreaLightUniformsLib.init();
    const skyLight = new THREE.RectAreaLight(0xe6efff, 3.2, WINDOW.width, WINDOW.height);
    skyLight.position.set(WINDOW.x, WINDOW.y, WINDOW.z + 0.6);
    skyLight.lookAt(WINDOW.x, WINDOW.y - 4, 0);
    scene.add(skyLight);

    // Soleil qui passe par la fenêtre : il porte les ombres principales.
    const sun = new THREE.DirectionalLight(0xfff0dc, 2.6);
    sun.position.set(-20, 30, -32);
    sun.target.position.set(0, 0, 3);
    sun.castShadow = true;
    sun.shadow.mapSize.set(4096, 4096);
    Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 100 });
    sun.shadow.bias = -0.0003;
    sun.shadow.normalBias = 0.025;
    sun.shadow.radius = 10;
    sun.shadow.blurSamples = 20;
    scene.add(sun, sun.target);
}

export function buildRoomScene(scene) {
    scene.background = new THREE.Color(WALL_COLOR);
    scene.add(buildRoom(), buildTable(), buildLaptop(), buildClock(), buildMug(), buildBooks(), buildLamp(scene));
    buildLights(scene);
}
