"""City style prompt and landmark presets for Palma de Mallorca isometric Nano Banana painting."""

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
    "STRICT GEOMETRY RULES: Treat the input 3D render as an exact architectural blueprint. "
    "Do NOT move, add, remove, resize, rotate, or re-project any building, roof ridge, street, "
    "courtyard, tree, coastline, or cast shadow. Keep the exact orthographic isometric camera "
    "angle (35.264° elevation) and sun direction from the upper-left. "
    "Only enrich surfaces, materials, architectural facade details, windows, roof textures, "
    "foliage texture, street textures, and gentle hand-painted ink-and-watercolor illustration "
    "shading directly on top of the existing geometry."
)

CONTINUATION_RULES = (
    "SEAMLESS CONTINUATION RULES: The input image already contains a completed, illustrated "
    "border strip along one or more edges (copied from adjacent finished tiles) and a raw "
    "flat-shaded 3D render in the remaining area. "
    "Preserve the already-illustrated border strip PIXEL-FOR-PIXEL without shifting its colors, "
    "lighting, or line weight, and seamlessly repaint the raw 3D area so it continues the exact "
    "same palette, brush/ink texture, window density, and warmth with zero visible seam."
)

STYLE_REF_RULES = (
    "STYLE CONSISTENCY: Match the exact color temperature, ink line weight, watercolor/gouache "
    "paper grain, roof saturation, foliage style, and shadow warmth of the provided STYLE "
    "REFERENCE tile so all tiles stitch into one unified illustrated map."
)


CITY_PRESETS: dict[str, CityPreset] = {
    "palma": CityPreset(
        name="palma",
        title="Palma de Mallorca · mapa isométrico ilustrado",
        language="es",
        sea_hex="#6fa8b8",
        paper_hex="#efe6d3",
        style_prompt=(
            "Repaint this orthographic 3D isometric city tile of Palma de Mallorca into a rich, "
            "hand-crafted architectural miniature illustration (inspired by classic European "
            "bird's-eye city panoramas and gouache-and-ink cartography). "
            "Render warm Mallorcan marès golden sandstone and sun-baked ochre/cream/terracotta "
            "plaster facades with finely scaled balconies, dark green wooden persiana shutters, "
            "arched ground-floor doorways, and crisp terracotta barrel-tile pitched roofs plus "
            "textured pale stone flat terraces with subtle parapet walls and rooftop pergolas. "
            "Paint Mediterranean pines, palms, and courtyard trees with delicate dappled foliage "
            "instead of faceted spheres; give avenues warm limestone paving, subtle crosswalks, "
            "and tiny muted Mediterranean street life; render the bay water in serene turquoise-teal "
            "with delicate shoreline ripples and quiet marina piers. "
            "Keep fine warm sepia ink edges and cohesive golden late-morning sunlight."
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
            "large Gothic rose window, the bell tower, and the reflecting pool of Parc de la Mar "
            "below the historic sandstone city walls."
        ),
    ),
    "bellver": LandmarkPreset(
        name="bellver",
        city="palma",
        lon=2.61942,
        lat=39.56386,
        view_h_m=240.0,
        prompt=(
            "Focus on Castell de Bellver surrounded by pine forest. Keeping the exact orthographic "
            "isometric projection and footprint, faithfully illustrate the unique circular Gothic "
            "golden sandstone castle with its central round courtyard, three attached semicircular "
            "towers, the detached freestanding Torre de l'Homenatge connected by a high stone bridge, "
            "and dense Mediterranean pine woods wrapping the hilltop."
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
    """Compose the final painting prompt for a map tile."""
    parts = [city_prompt.strip(), "", GEOMETRY_LOCK_RULES]
    if has_style_ref:
        parts.extend(["", STYLE_REF_RULES])
    if has_neighbor_strip:
        parts.extend(["", CONTINUATION_RULES])
    if extra_instructions:
        parts.extend(["", extra_instructions.strip()])
    return "\n".join(parts)
