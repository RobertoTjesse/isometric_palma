# Palma de Mallorca · mapa isométrico 3D

Miniatura isométrica interactiva del centro de Palma (distrito 3-30-300) hecha con datos abiertos:
edificios LoD 2.2 con tejados reales (roofer a partir de Catastro + LiDAR PNOA), calles, usos del
suelo, agua, árboles (14 902) y mar. Se ve en el navegador, sin servidor ni claves de API en tiempo de
ejecución.

## Cómo verlo

La página carga módulos ES y datos con `fetch`, así que necesita un servidor HTTP local:

```bash
cd isometric_palma
python3 -m http.server 8765
# abrir http://127.0.0.1:8765/isometric.html
```

- Arrastrar: mover · rueda/pellizco: zoom · botones ⟲ ⟳ o teclas Q/E: girar 45°.
- Botones: **Encajar** (ver toda la maqueta), **Árboles**, **Bordes** (contornos de tinta),
  **Sombras** (más lento en móvil), **PNG** (descargar la vista actual).
- Teclas: `+`/`-` zoom, `0` encajar.

![Vista general](docs/isometric_hero.png)

## Datos y créditos

| Capa | Fuente |
|---|---|
| Edificios LoD 2.2 (tejados y muros) | `roofer` sobre Catastro + LiDAR PNOA (IGN) |
| Calles, usos del suelo, agua, costa | © OpenStreetMap contributors |
| Árboles (altura estimada) | datos del visor original |

- Edificios: © Catastro + PNOA © IGN (CC-BY 4.0).
- Calles, usos y agua: © OpenStreetMap (ODbL).

## Estructura

```
isometric.html      página (three.js 0.170 por import map CDN, sin build)
iso/iso.js          escena: cámara ortográfica isométrica, carga LoD 2.2 (3D Tiles 1.1),
                    calles, árboles instanciados, controles, export PNG
data/lod2/          teselas glTF LoD 2.2 + tileset_flat.json
data/iso/           capas preparadas (geojson compacto, trees.json, meta.json)
docs/               imagen de portada
painter/            pipeline de pintado con Gemini Nano Banana 3 (captura, pintado,
                    monumentos como La Seu, cosido multibanda y visor estático)
```

## Pintado con Gemini Nano Banana 3 (`painter/`)

El paquete en `painter/` captura teselas ortográficas deterministas (`2048×2048 px`, solape `256 px`,
frustum de sombras anclado al mundo), repinta con `gemini-nano-banana-3` manteniendo consistencia entre
vecinas y una tesela piloto de referencia, soporta pasadas dedicadas para monumentos (**La Seu** y
**Castell de Bellver** con fotos de referencia) y genera un visor estático `painted.html` con pirámide
WebP (sin claves de API en el navegador). Consulta [`painter/README.md`](painter/README.md).

## Notas técnicas

- Sistema local ENU en metros alrededor de `LON0/LAT0` (centro del recorte); las teselas LoD 2.2
  (3D Tiles 1.1, glTF Y-up, transform en columna mayor) se llevan a ese marco con
  `ENU_from_ECEF · tileTransform · rotX(+90°)` y se corrige la caída por curvatura del terreno.
- Los tejados se colorean en el shader (teja / plano) por la normal geométrica; los muros toman un
  tono cálido determinista por edificio (`_feature_id_0`).
- Sin build: basta con servir la carpeta.
