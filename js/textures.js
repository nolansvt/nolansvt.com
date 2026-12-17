// Textures de bois calculées dans la page (aucune image à télécharger) :
// veinage, cernes, pores et relief, pour la table, le parquet, l'échiquier et les pièces.
import * as THREE from 'three';

// ---------- Bruit ----------
function hash(x, y, seed) {
    let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function valueNoise(x, y, seed) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const sx = xf * xf * (3 - 2 * xf);
    const sy = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi, seed);
    const b = hash(xi + 1, yi, seed);
    const c = hash(xi, yi + 1, seed);
    const d = hash(xi + 1, yi + 1, seed);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function fbm(x, y, seed, octaves = 4) {
    let sum = 0;
    let amplitude = 0.5;
    let frequency = 1;
    for (let i = 0; i < octaves; i += 1) {
        sum += valueNoise(x * frequency, y * frequency, seed + i * 17) * amplitude;
        frequency *= 2.03;
        amplitude *= 0.5;
    }
    return sum;
}

// ---------- Essences de bois ----------
export const WOODS = {
    oak: { light: [176, 128, 86], dark: [118, 78, 48], rings: 0.055, contrast: 0.7 },
    walnut: { light: [112, 74, 50], dark: [58, 37, 25], rings: 0.07, contrast: 0.75 },
    maple: { light: [236, 214, 176], dark: [205, 173, 128], rings: 0.04, contrast: 0.45 },
    darkWalnut: { light: [92, 60, 40], dark: [44, 28, 19], rings: 0.08, contrast: 0.7 },
    boxwood: { light: [232, 216, 182], dark: [200, 172, 124], rings: 0.05, contrast: 0.5 },
    ebony: { light: [44, 36, 32], dark: [16, 13, 12], rings: 0.09, contrast: 0.5 },
};

const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (v) => Math.min(1, Math.max(0, v));

// Calcule couleur et relief d'un point de bois. u suit le fil du bois, v le traverse.
function woodSample(wood, u, v, seed, tint = 1) {
    const warp = fbm(u * 0.004, v * 0.018, seed, 3) * 9;
    const t = v * wood.rings + warp;
    const ring = Math.pow(t - Math.floor(t), 2.4);                 // cernes : bois d'été plus sombre
    const streak = fbm(u * 0.012, v * 0.55, seed + 5, 3);           // fines stries le long du fil
    const pore = valueNoise(u * 0.9, v * 2.4, seed + 9) > 0.86 ? 0.35 : 0;
    const mix = clamp01((ring * 0.55 + (streak - 0.25) * 0.6 + pore * 0.4) * wood.contrast + 0.15);
    return {
        r: lerp(wood.light[0], wood.dark[0], mix) * tint,
        g: lerp(wood.light[1], wood.dark[1], mix) * tint,
        b: lerp(wood.light[2], wood.dark[2], mix) * tint,
        height: 1 - mix * 0.7 - pore * 0.5,
    };
}

function createCanvases(width, height) {
    const color = document.createElement('canvas');
    const bump = document.createElement('canvas');
    color.width = bump.width = width;
    color.height = bump.height = height;
    const colorCtx = color.getContext('2d');
    const bumpCtx = bump.getContext('2d');
    return {
        color, bump,
        colorData: colorCtx.createImageData(width, height),
        bumpData: bumpCtx.createImageData(width, height),
        flush() { colorCtx.putImageData(this.colorData, 0, 0); bumpCtx.putImageData(this.bumpData, 0, 0); },
    };
}

// Remplit un rectangle de bois. vertical : le fil du bois va de haut en bas.
function paintWood(target, width, rect, wood, { seed, offsetU = 0, offsetV = 0, vertical = false, tint = 1 }) {
    for (let y = rect.y; y < rect.y + rect.h; y += 1) {
        for (let x = rect.x; x < rect.x + rect.w; x += 1) {
            const u = (vertical ? y : x) + offsetU;
            const v = (vertical ? x : y) + offsetV;
            const s = woodSample(wood, u, v, seed, tint);
            const i = (y * width + x) * 4;
            target.colorData.data[i] = s.r;
            target.colorData.data[i + 1] = s.g;
            target.colorData.data[i + 2] = s.b;
            target.colorData.data[i + 3] = 255;
            const h = s.height * 255;
            target.bumpData.data[i] = h;
            target.bumpData.data[i + 1] = h;
            target.bumpData.data[i + 2] = h;
            target.bumpData.data[i + 3] = 255;
        }
    }
}

function toTextures(target, { repeat = [1, 1], rotation = 0 } = {}) {
    target.flush();
    const make = (canvas, isColor) => {
        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.RepeatWrapping;
        texture.repeat.set(...repeat);
        texture.rotation = rotation;
        texture.center.set(0.5, 0.5);
        texture.anisotropy = 8;
        return texture;
    };
    return { map: make(target.color, true), bumpMap: make(target.bump, false) };
}

// ---------- Textures prêtes à l'emploi ----------
export function woodTextures(wood, { size = 512, seed = 1, repeat, rotation } = {}) {
    const target = createCanvases(size, size);
    paintWood(target, size, { x: 0, y: 0, w: size, h: size }, wood, { seed });
    return toTextures(target, { repeat, rotation });
}

// Parquet : des lames décalées, chacune avec sa teinte, et des joints sombres.
export function floorTextures({ size = 1024, planks = 8, seed = 3 } = {}) {
    const target = createCanvases(size, size);
    const plankHeight = size / planks;
    for (let row = 0; row < planks; row += 1) {
        const joint = Math.floor(hash(row, 1, seed) * size);
        const segments = [[0, joint], [joint, size]];
        segments.forEach(([start, end], index) => {
            const tint = 0.86 + hash(row, index + 4, seed) * 0.22;
            paintWood(target, size, { x: start, y: row * plankHeight, w: end - start, h: plankHeight }, WOODS.oak,
                { seed: seed + row * 3 + index, offsetU: row * 517, offsetV: row * 91, tint });
        });
        darkenLine(target, size, 0, row * plankHeight, size, 2);
        darkenLine(target, size, joint, row * plankHeight, 2, plankHeight);
    }
    return toTextures(target);
}

function darkenLine(target, width, x0, y0, w, h) {
    for (let y = y0; y < y0 + h; y += 1) {
        for (let x = x0; x < Math.min(width, x0 + w); x += 1) {
            const i = (y * width + x) * 4;
            for (let c = 0; c < 3; c += 1) target.colorData.data[i + c] *= 0.45;
            for (let c = 0; c < 3; c += 1) target.bumpData.data[i + c] = 0;
        }
    }
}

// Plateau : 64 cases d'érable et de noyer, fil du bois alterné, comme un vrai échiquier marqueté.
export function boardTextures({ size = 1024, seed = 11 } = {}) {
    const target = createCanvases(size, size);
    const cell = size / 8;
    for (let row = 0; row < 8; row += 1) {
        for (let col = 0; col < 8; col += 1) {
            const isDark = (row + col) % 2 === 1;
            paintWood(target, size, { x: col * cell, y: row * cell, w: cell, h: cell }, isDark ? WOODS.walnut : WOODS.maple,
                { seed: seed + row * 8 + col, offsetU: col * 301, offsetV: row * 173, vertical: (row + col) % 4 < 2 });
        }
    }
    return toTextures(target);
}

// Mur : enduit légèrement irrégulier.
export function plasterTextures({ size = 512, seed = 21 } = {}) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    const data = ctx.createImageData(size, size);
    for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
            const n = fbm(x * 0.05, y * 0.05, seed, 4) * 0.7 + valueNoise(x * 0.6, y * 0.6, seed + 3) * 0.3;
            const i = (y * size + x) * 4;
            data.data[i] = data.data[i + 1] = data.data[i + 2] = n * 255;
            data.data[i + 3] = 255;
        }
    }
    ctx.putImageData(data, 0, 0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(8, 4);
    return texture;
}
