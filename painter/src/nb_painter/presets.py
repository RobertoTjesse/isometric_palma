"""Technique-only city prompt and landmark presets for Palma de Mallorca (Tiny London / Toronto style)."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class CityPreset:
    name: str
    title: str
    language: str
    style_prompt: str
    sea_hex: str
    paper_hex: str


@dataclass(frozen=True)
class LandmarkPreset:
    name: str
    city: str
    lon: float
    lat: float
    view_h_m: float
    prompt: str


GEOMETRY_LOCK_RULES = (
    "STRICT FIDELITY RULES: Redraw EXACTLY what the input 3D render shows, pixel for pixel. "
    "Do NOT shift, zoom, rotate, add, remove, or invent any object, building, roofline, path, "
    "tree, shoreline, text label, or vehicle. Leave all streets and plazas completely free of "
    "cars, buses, or people (animated traffic is layered separately). Keep the exact orthographic "
    "isometric projection and upper-left sunlight direction."
)

CONTINUATION_RULES = (
    "SEAMLESS CONTINUATION RULES: The input image already contains a completed, illustrated "
    "border strip along one or more edges (copied from adjacent finished tiles) and a raw "
    "flat-shaded 3D render in the remaining area. "
    "Preserve the already-illustrated border strip PIXEL-FOR-PIXEL without shifting its colors, "
    "lighting, or line weight, and seamlessly repaint the raw 3D area using the exact same "
    "drawing technique and warmth with zero visible seam."
)

STYLE_REF_RULES = (
    "STYLE CONSISTENCY: Match the exact color temperature, sepia ink line weight, gouache "
    "brush texture, roof saturation, shadow warmth, and paper grain of the provided STYLE "
    "REFERENCE tile so all tiles read as one unified hand-drawn map."
)


CITY_PRESETS: dict[str, CityPreset] = {
    "palma": CityPreset(
        name="palma",
        title="Palma de Mallorca · mapa isométrico ilustrado",
        language="es",
        sea_hex="#6fa8b8",
        paper_hex="#efe6d3",
        style_prompt=(
            "Translate this orthographic 3D city render into a crisp, hand-drawn architectural "
            "miniature illustration using warm sepia ink outlines and flat gouache-and-watercolor "
            "washes on subtle cream cotton paper. "
            "Use a sun-baked Mediterranean palette: warm sandstone ochre, cream plaster, muted "
            "terracotta roof shading, soft olive-sage foliage brushwork, warm limestone ground "
            "tones, and serene turquoise-teal water with delicate flat tonal shading. "
            "Keep linework fine, clean, and uniform in thickness; render soft directional "
            "late-morning shadows from the upper-left with warm ambient fill. "
            "Focus purely on surface texture, architectural facade rhythm, roof tiling grain, "
            "and painterly foliage texture without inventing extra objects or text."
        ),
    ),
}


LANDMARK_PRESETS: dict[str, LandmarkPreset] = {
    "la_seu": LandmarkPreset(
        name="la_seu",
        city="palma",
        lon=2.64815,
        lat=39.56744,
        view_h_m=280.0,
        prompt=(
            "Focus on the Cathedral of Santa Maria of Palma (La Seu) and adjacent Royal Palace "
            "of La Almudaina and Parc de la Mar. Using the provided reference photo(s) for "
            "architectural accuracy while strictly keeping the exact orthographic isometric "
            "projection, footprint, scale, and surrounding street alignment of the 3D render, "
            "faithfully illustrate La Seu's golden marès sandstone Gothic nave, rhythmic row of "
            "slender flying buttresses and tall pinnacles along the seaward facade, the iconic "
            "large Gothic rose window, the bell tower, and the reflecting pool of Parc de la Mar."
        ),
    ),
    "bellver": LandmarkPreset(
        name="bellver",
        city="palma",
        lon=2.61942,
        lat=39.56386,
        view_h_m=240.0,
        prompt=(
            "Focus on Castell de Bellver. Keeping the exact orthographic isometric projection "
            "and footprint, faithfully illustrate the circular Gothic golden sandstone castle "
            "with its central round courtyard, three attached semicircular towers, and the "
            "detached freestanding Torre de l'Homenatge connected by its stone bridge."
        ),
    ),
}


def build_tile_prompt(
    city_prompt: str,
    *,
    has_style_ref: bool = False,
    has_neighbor_strip: bool = False,
    extra_instructions: str | None = None,
) -> str:
    """Compose the final painting prompt for a map tile (fidelity first, technique second)."""
    parts = [GEOMETRY_LOCK_RULES, "", city_prompt.strip()]
    if has_style_ref:
        parts.extend(["", STYLE_REF_RULES])
    if has_neighbor_strip:
        parts.extend(["", CONTINUATION_RULES])
    if extra_instructions:
        parts.extend(["", extra_instructions.strip()])
    return "\n".join(parts)
