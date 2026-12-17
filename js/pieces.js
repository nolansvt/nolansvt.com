// Échiquier et pièces, construits en géométrie simple (aucun modèle à télécharger).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { WOODS, woodTextures, boardTextures } from './textures.js';

// Position après 1.e4 e5 2.Fc4 Cc6 : une ouverture italienne qui commence.
const POSITION = {
    white: { a1: 'rook', b1: 'knight', c1: 'bishop', d1: 'queen', e1: 'king', g1: 'knight', h1: 'rook', c4: 'bishop',
        a2: 'pawn', b2: 'pawn', c2: 'pawn', d2: 'pawn', e4: 'pawn', f2: 'pawn', g2: 'pawn', h2: 'pawn' },
    black: { a8: 'rook', b8: null, c8: 'bishop', d8: 'queen', e8: 'king', f8: 'bishop', g8: 'knight', h8: 'rook', c6: 'knight',
        a7: 'pawn', b7: 'pawn', c7: 'pawn', d7: 'pawn', e5: 'pawn', f7: 'pawn', g7: 'pawn', h7: 'pawn' },
};

export function squareToLocal(square) {
    const file = square.charCodeAt(0) - 97;
    const rank = Number(square[1]) - 1;
    return { x: file - 3.5, z: 3.5 - rank, file, rank };
}

const squareName = (file, rank) => `${String.fromCharCode(97 + file)}${rank + 1}`;

// Cases où la pièce peut aller, en tenant compte des autres pièces du plateau.
export function legalMoves(type, color, square, occupancy) {
    const { file, rank } = squareToLocal(square);
    const inside = (f, r) => f >= 0 && f < 8 && r >= 0 && r < 8;
    const moves = [];
    const tryAdd = (f, r) => {
        if (!inside(f, r)) return false;
        const other = occupancy.get(squareName(f, r));
        if (!other) { moves.push(squareName(f, r)); return true; }
        if (other !== color && type !== 'pawn') moves.push(squareName(f, r));
        return false;
    };
    const ray = (df, dr) => { let f = file + df; let r = rank + dr; while (tryAdd(f, r)) { f += df; r += dr; } };
    const straight = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const diagonal = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
    const forward = color === 'white' ? 1 : -1;

    if (type === 'rook') straight.forEach(([a, b]) => ray(a, b));
    if (type === 'bishop') diagonal.forEach(([a, b]) => ray(a, b));
    if (type === 'queen') [...straight, ...diagonal].forEach(([a, b]) => ray(a, b));
    if (type === 'king') [...straight, ...diagonal].forEach(([a, b]) => tryAdd(file + a, rank + b));
    if (type === 'knight') [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]]
        .forEach(([a, b]) => tryAdd(file + a, rank + b));
    if (type === 'pawn' && tryAdd(file, rank + forward)) {
        const startRank = color === 'white' ? 1 : 6;
        if (rank === startRank) tryAdd(file, rank + 2 * forward);
    }
    return moves;
}

// Profil de révolution lissé par une courbe, pour des pièces tournées comme du vrai bois.
function lathe(profile, material) {
    const curve = new THREE.SplineCurve(profile.map(([radius, height]) => new THREE.Vector2(radius, height)));
    const points = curve.getPoints(profile.length * 8)
        .map((point) => new THREE.Vector2(Math.max(0, point.x), Math.max(0, point.y)));
    return new THREE.Mesh(new THREE.LatheGeometry(points, 64), material);
}

function ball(radius, y, material, scaleY = 1) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 40, 28), material);
    mesh.position.y = y;
    mesh.scale.y = scaleY;
    return mesh;
}

function block(size, position, material) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
    mesh.position.set(...position);
    return mesh;
}

const BUILDERS = {
    pawn: (m) => [
        lathe([[0, 0], [0.32, 0], [0.32, 0.07], [0.26, 0.12], [0.17, 0.2], [0.12, 0.42], [0.19, 0.46], [0.19, 0.5], [0.09, 0.53], [0, 0.53]], m),
        ball(0.16, 0.65, m),
    ],
    rook: (m) => [
        lathe([[0, 0], [0.36, 0], [0.36, 0.08], [0.3, 0.14], [0.23, 0.24], [0.21, 0.64], [0.29, 0.68], [0.29, 0.88], [0, 0.88]], m),
        ...[0, 1, 2, 3].map((i) => {
            const angle = (i * Math.PI) / 2 + Math.PI / 4;
            return block([0.12, 0.13, 0.12], [Math.cos(angle) * 0.19, 0.94, Math.sin(angle) * 0.19], m);
        }),
    ],
    bishop: (m) => [
        lathe([[0, 0], [0.34, 0], [0.34, 0.07], [0.28, 0.13], [0.17, 0.26], [0.12, 0.66], [0.21, 0.7], [0.21, 0.74], [0.11, 0.76], [0, 0.76]], m),
        ball(0.16, 0.94, m, 1.35),
        ball(0.05, 1.18, m),
    ],
    queen: (m) => [
        lathe([[0, 0], [0.38, 0], [0.38, 0.08], [0.31, 0.14], [0.19, 0.3], [0.13, 0.86], [0.25, 0.92], [0.25, 0.96], [0.16, 0.99], [0.24, 1.16], [0, 1.16]], m),
        ...Array.from({ length: 8 }, (_, i) => {
            const bead = ball(0.05, 1.18, m);
            bead.position.x = Math.cos((i * Math.PI) / 4) * 0.21;
            bead.position.z = Math.sin((i * Math.PI) / 4) * 0.21;
            return bead;
        }),
        ball(0.08, 1.26, m),
    ],
    king: (m) => [
        lathe([[0, 0], [0.38, 0], [0.38, 0.08], [0.31, 0.14], [0.19, 0.3], [0.14, 0.92], [0.26, 0.98], [0.26, 1.02], [0.16, 1.05], [0.21, 1.2], [0, 1.2]], m),
        block([0.08, 0.32, 0.08], [0, 1.36, 0], m),
        block([0.24, 0.08, 0.08], [0, 1.4, 0], m),
    ],
    knight: (m) => {
        const outline = [[-0.22, 0], [0.2, 0], [0.12, 0.25], [0.16, 0.42], [0.34, 0.52], [0.36, 0.62], [0.2, 0.78], [0.06, 0.86], [0.02, 0.95], [-0.06, 0.84], [-0.18, 0.74], [-0.24, 0.5]];
        const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
        const head = new THREE.Mesh(
            new THREE.ExtrudeGeometry(shape, { depth: 0.2, curveSegments: 24, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 5 }),
            m,
        );
        head.position.set(0, 0.26, -0.11);
        return [lathe([[0, 0], [0.35, 0], [0.35, 0.07], [0.28, 0.13], [0.25, 0.2], [0.23, 0.28], [0, 0.28]], m), head];
    },
};

// Buis pour les blancs, ébène pour les noirs : fil du bois vertical, finition vernie.
let pieceWoods = null;
function pieceWood(color) {
    if (!pieceWoods) {
        pieceWoods = {
            white: woodTextures(WOODS.boxwood, { size: 256, seed: 41, rotation: Math.PI / 2, repeat: [2, 1] }),
            black: woodTextures(WOODS.ebony, { size: 256, seed: 43, rotation: Math.PI / 2, repeat: [2, 1] }),
        };
    }
    return pieceWoods[color];
}

function buildPiece(type, color) {
    const wood = pieceWood(color);
    const material = new THREE.MeshPhysicalMaterial({
        map: wood.map,
        bumpMap: wood.bumpMap,
        bumpScale: 0.4,
        roughness: color === 'white' ? 0.45 : 0.32,
        clearcoat: 0.9,
        clearcoatRoughness: 0.12,
        emissive: 0x2450e6,
        emissiveIntensity: 0,
    });
    const group = new THREE.Group();
    BUILDERS[type](material).forEach((mesh) => {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
    });
    // Les cavaliers regardent vers l'adversaire.
    if (type === 'knight') group.rotation.y = color === 'white' ? -Math.PI / 2 : Math.PI / 2;
    group.userData = { type, color, material };
    return group;
}

export function buildChessSet() {
    const board = new THREE.Group();
    const marquetry = boardTextures();
    const surface = new THREE.Mesh(
        new THREE.PlaneGeometry(8, 8),
        new THREE.MeshPhysicalMaterial({ map: marquetry.map, bumpMap: marquetry.bumpMap, bumpScale: 0.5, roughness: 0.38, clearcoat: 0.8, clearcoatRoughness: 0.1 }),
    );
    surface.rotation.x = -Math.PI / 2;
    surface.position.y = 0.061;
    surface.receiveShadow = true;
    board.add(surface);

    const walnut = woodTextures(WOODS.darkWalnut, { size: 512, seed: 17 });
    const frame = new THREE.Mesh(
        new RoundedBoxGeometry(9.2, 0.42, 9.2, 4, 0.12),
        new THREE.MeshPhysicalMaterial({ map: walnut.map, bumpMap: walnut.bumpMap, bumpScale: 0.6, roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.15 }),
    );
    frame.position.y = -0.17;
    frame.castShadow = true;
    frame.receiveShadow = true;
    board.add(frame);

    const pieces = new Map();
    const occupancy = new Map();
    Object.entries(POSITION).forEach(([color, squares]) => {
        Object.entries(squares).forEach(([square, type]) => {
            if (!type) return;
            const piece = buildPiece(type, color);
            const { x, z } = squareToLocal(square);
            piece.position.set(x, 0.06, z);
            piece.userData.square = square;
            piece.userData.baseY = 0.06;
            piece.userData.lift = 0;
            board.add(piece);
            pieces.set(square, piece);
            occupancy.set(square, color);
        });
    });
    return { board, pieces, occupancy };
}
