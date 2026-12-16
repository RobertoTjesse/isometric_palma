# Palma · pipeline de pintado v2 (Gemini Nano Banana 3 + QC + MultiDiffusion/LoRA)

Incorpora las mejoras clave de **Zürich (`zurich.isomap.app`)**, **Basel**, **Tiny London** e
**Isometric Toronto**:

- **Prompts orientados a técnica** (sin sustantivos que provoquen alucinaciones ni vehículos estáticos).
- **Captura determinista RGB + mapa de profundidad de 16 bits (`depth/`)** con espera de estabilidad
  de píxeles, frustum de sombras anclado al mundo y soporte multi-ángulo (`--angles -45,45,135,225`).
- **Control de calidad automático (`qc.py`)**: correlación de fase FFT (desplazamiento ≤ 1.5 px),
  alineación de bordes contra RGB+profundidad, detector de alucinaciones sobre el mar, deriva de
  luminancia y hoja de contacto de descartes (`rejected/rejected_contact_sheet.png`).
- **Límite duro de gasto (`--max-usd`)** + **Gemini Batch API a mitad de precio** (`batch-export` /
  `batch-import`).
- **Exportación para LoRA (`export-dataset`)** en formato `ostris/ai-toolkit` (`Qwen-Image-2.1-Turbo`,
  rank 32) + sampler **MultiDiffusion + RePaint (`nb_painter.joint.joint_denoise`)** para renderizar
  sin costuras por construcción.
- **Visor `painted.html` v2**: pirámides WebP + profundidad, estado en URL (`#z/lat/lng`), modos
  Día / Hora Dorada / Noche y deslizador 3D ↔ Pintado.

## Instalación

```bash
cd painter
uv sync
uv run playwright install chromium
```

## Flujo de trabajo

### 1. Capturar teselas RGB + profundidad de 16 bits (`25 cm/px`)

```bash
uv run nb-paint capture \
  --repo .. \
  --out ./runs/palma \
  --city palma --tile-size 2048 --overlap 256 --mpp 0.25
# O 4 direcciones de vista: --angles -45,45,135,225
```

### 2. Pintar piloto con QC automático y tope de gasto

```bash
GEMINI_API_KEY=... uv run nb-paint paint \
  --work ./runs/palma --pilot 2 --max-usd 2.0
```

### 3. Resto del mapa (o vía Batch API al 50% de coste)

```bash
# Directo con condicionamiento de vecinas + QC:
GEMINI_API_KEY=... uv run nb-paint paint \
  --work ./runs/palma \
  --style-ref ./runs/palma/painted/r00X_c00Y.png \
  --max-usd 15.0

# O generar JSONL para Gemini Batch API (pares profesor a mitad de precio):
uv run nb-paint batch-export --work ./runs/palma --out ./runs/palma/batch_in.jsonl
uv run nb-paint batch-import --work ./runs/palma --responses ./runs/palma/batch_out.jsonl
```

### 4. (Opcional) Exportar pares QC para LoRA (`ostris/ai-toolkit`) + MultiDiffusion

```bash
uv run nb-paint export-dataset --work ./runs/palma --out ./runs/palma/lora_dataset
```

### 5. Coser + pirámides WebP/profundidad + visor `painted.html`

```bash
uv run nb-paint stitch --work ./runs/palma --site-dir ./runs/palma/site
python3 -m http.server 8766 -d ./runs/palma/site
```

## Pruebas locales

```bash
uv run python -m unittest -v tests/test_pipeline.py
```
