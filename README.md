# nolansvt.com

Portfolio de Nolan Savatier. La page s'ouvre sur un échiquier en 3D, où chaque pièce présente une partie du parcours, puis détaille les expériences, les projets et les compétences.

## Fonctionnement

- HTML, CSS et JavaScript, sans étape de build.
- Scène 3D avec [Three.js](https://threejs.org), chargé depuis un CDN. Les textures de bois sont dessinées par le code.
- L'image n'est recalculée que lorsque quelque chose bouge.
- Sans WebGL, les fiches s'affichent les unes sous les autres.

| Fichier | Rôle |
|---|---|
| `js/tour.js` | Navigation entre les pièces, avec ou sans 3D |
| `js/main.js` | Caméra, sélection des pièces, placement des bulles |
| `js/pieces.js` | Échiquier et pièces |
| `js/room.js` | Pièce, table, objets et lumières |
| `js/render.js` | Ombres et effets |
| `js/textures.js` | Textures de bois et de plâtre |

## Lancer en local

```bash
python3 -m http.server 8766 --bind 127.0.0.1
```

`main` est la version en ligne, `dev` la version de travail.
