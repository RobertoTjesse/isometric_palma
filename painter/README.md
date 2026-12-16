# Palma · pipeline de pintado con Gemini Nano Banana 3

Captura determinista de teselas WebGL, repintado ilustrado con **`gemini-nano-banana-3`**,
pasada dedicada para monumentos (**La Seu**, **Castell de Bellver**), cosido multibanda y visor
estático `painted.html` con pirámide de teselas WebP (sin claves de API en tiempo de ejecución).

## Instalación

```bash
cd painter
uv sync
uv run playwright install chromium
```

## Flujo de trabajo

### 1. Capturar teselas 3D (`2048×2048 px`, solape `256 px`)

```bash
uv run nb-paint capture \
  --repo .. \
  --out ./runs/palma \
  --city palma \
  --tile-size 2048 --overlap 256 --mpp 0.5
```

- Oculta la interfaz y la viñeta automáticamente.
- Fija el frustum de sombras a una rejilla de téxeles en coordenadas del mundo para evitar saltos en los bordes.
- Clasifica y omite teselas puramente de mar o margen en `manifest.json`, y genera `capture_grid.png`.

### 2. Pintar 1–2 teselas piloto y revisar

```bash
# Vista previa del plan y del prompt sin consumir créditos:
uv run nb-paint paint --work ./runs/palma --pilot 2 --dry-run

# Pintar 2 teselas piloto con Gemini Nano Banana 3:
GEMINI_API_KEY=... uv run nb-paint paint --work ./runs/palma --pilot 2
# (también acepta --env-file /ruta/a/.env)
```

Revisa las comparativas lado a lado en `./runs/palma/pilot_review/*_compare.png`.

### 3. Pintar el resto del mapa (condicionado por vecinas)

```bash
GEMINI_API_KEY=... uv run nb-paint paint \
  --work ./runs/palma \
  --style-ref ./runs/palma/painted/r00X_c00Y.png
```

Expande por BFS desde la tesela piloto pegando las franjas de solape ya pintadas en la entrada de cada
tesela vecina y manteniendo el estilo con `--style-ref`. Es 100% reanudable (`paint_state.json`).

### 4. Coser + pirámide WebP + visor `painted.html`

```bash
uv run nb-paint stitch --work ./runs/palma --site-dir ./runs/palma/site
python3 -m http.server 8766 -d ./runs/palma/site
# abrir http://127.0.0.1:8766/painted.html
```

### 5. Pasada dedicada para monumentos (La Seu / Castell de Bellver)

```bash
GEMINI_API_KEY=... uv run nb-paint landmark \
  --work ./runs/palma \
  --name la_seu \
  --box 4200,5100,1400,1400 \
  --ref-photo ./refs/la_seu.jpg \
  --style-ref ./runs/palma/painted/r00X_c00Y.png

# Regenerar la pirámide WebP tras integrar el monumento:
uv run nb-paint stitch --work ./runs/palma --site-dir ./runs/palma/site --pyramid-only
```

## Pruebas locales sin coste de API

```bash
uv run python -m unittest -v tests/test_pipeline.py
```
