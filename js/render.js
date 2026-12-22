// Rendu « photo » : ombres douces, anticrénelage,
// flou de profondeur sur la pièce choisie et vignettage.
// Sur téléphone, on garde les ombres et on saute les effets les plus coûteux.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { VignetteShader } from 'three/addons/shaders/VignetteShader.js';

const EFFECTS_MIN_WIDTH = 900;
const BOKEH = { aperture: 0.0016, maxblur: 0.006 };

export function createRenderer(canvas) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.autoUpdate = false; // recalculées seulement quand une pièce bouge (voir main.js)
    renderer.shadowMap.type = THREE.VSMShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.95;
    return renderer;
}

// Renvoie un objet { render, setSize, setFocus, setBlur, compile } ; sans effets si l'écran est petit ou si ça échoue.
export function createPipeline(renderer, scene, camera) {
    const plain = {
        render: () => renderer.render(scene, camera),
        setSize: () => {},
        setFocus: () => {},
        setBlur: () => {},
        compile: () => renderer.compileAsync(scene, camera),
    };
    if (window.innerWidth < EFFECTS_MIN_WIDTH) return plain;

    try {
        const size = renderer.getSize(new THREE.Vector2());
        const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 2 });
        const composer = new EffectComposer(renderer, target);
        composer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
        composer.addPass(new RenderPass(scene, camera));

        let blur = 0;
        const bokeh = new BokehPass(scene, camera, { focus: 10, ...BOKEH });
        composer.addPass(bokeh);

        composer.addPass(new OutputPass());

        const vignette = new ShaderPass(VignetteShader);
        vignette.uniforms.offset.value = 0.95;
        vignette.uniforms.darkness.value = 1.05;
        composer.addPass(vignette);

        return {
            render: () => composer.render(),
            // Les shaders dépendent de la cible : on les prépare pour celle des effets.
            compile: () => {
                renderer.setRenderTarget(target);
                const ready = renderer.compileAsync(scene, camera);
                renderer.setRenderTarget(null);
                return ready;
            },
            setSize: (width, height) => composer.setSize(width, height),
            // Plus la caméra est loin, moins on floute : la vue d'ensemble reste nette.
            // blur va de 0 (caméra en mouvement, passe sautée) à 1 (à l'arrêt).
            setBlur: (value) => { blur = value; bokeh.enabled = value > 0; },
            setFocus: (distance) => {
                bokeh.uniforms.focus.value = distance;
                bokeh.uniforms.aperture.value = blur * BOKEH.aperture * Math.min(1, (10 / distance) ** 2);
            },
        };
    } catch (error) {
        console.warn('Effets photo désactivés :', error);
        return plain;
    }
}
