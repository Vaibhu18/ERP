import { Font } from "@react-pdf/renderer";
import latin400 from "@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff";
import latin600 from "@fontsource/noto-sans/files/noto-sans-latin-600-normal.woff";
import latin700 from "@fontsource/noto-sans/files/noto-sans-latin-700-normal.woff";
import latinExt400 from "@fontsource/noto-sans/files/noto-sans-latin-ext-400-normal.woff";
import latinExt600 from "@fontsource/noto-sans/files/noto-sans-latin-ext-600-normal.woff";
import latinExt700 from "@fontsource/noto-sans/files/noto-sans-latin-ext-700-normal.woff";

/**
 * Font stack for every PDF. The built-in PDF fonts have no ₹ glyph, so we embed Noto Sans:
 * the latin subset covers text, latin-ext supplies ₹ (U+20B9) as a per-glyph fallback.
 * Only weights 400 / 600 / 700 are registered — use those in PDF styles.
 */
export const PDF_FONT = ["NotoSans", "NotoSansExt"];

const WEB_SOURCES = {
    latin: { 400: latin400, 600: latin600, 700: latin700 },
    latinExt: { 400: latinExt400, 600: latinExt600, 700: latinExt700 },
};

const family = (sources) =>
    Object.entries(sources).map(([weight, src]) => ({ src, fontWeight: Number(weight) }));

let registered = false;

/** Registers the PDF fonts once. `sources` can be overridden (e.g. file paths when rendering in Node). */
export const registerPdfFonts = (sources = WEB_SOURCES) => {
    if (registered) return;
    registered = true;
    Font.register({ family: PDF_FONT[0], fonts: family(sources.latin) });
    Font.register({ family: PDF_FONT[1], fonts: family(sources.latinExt) });
    // Never hyphenate names, amounts or IDs
    Font.registerHyphenationCallback((word) => [word]);
};
