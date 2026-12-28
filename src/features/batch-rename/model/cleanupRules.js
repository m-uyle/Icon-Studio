/**
 * Pure cleanup helpers for stripping Figma / design-tool export artifacts
 * from base icon filenames (no `.svg` extension).
 */

const FIGMA_PATH_PREFIX_RE = /^(?:[^/\\]+[/\\]\s*)+/u;
const FIGMA_VARIANT_PREFIX_RE =
  /^(?:(?:property\s*\d+|state|style|variant|type|size|theme|mode|color|weight|filled|stroke|active|selected|disabled)\s*=\s*)+/iu;
const FIGMA_KV_PAIR_RE = /^([a-z][a-z0-9\s]*?)\s*=\s*(.+)$/iu;
const FIGMA_NAME_KEYS = new Set(["name", "icon", "glyph", "symbol", "label"]);
const FIGMA_SKIP_KEYS = new Set([
  "size",
  "state",
  "style",
  "theme",
  "mode",
  "color",
  "weight",
  "filled",
  "stroke",
  "active",
  "selected",
  "disabled",
]);
const COMMON_ICON_PREFIX_RE =
  /^(?:ic|icon|ico|svg|glyph|img)[-_.\s]+(?=[a-z0-9])/iu;
const COMMON_ICON_SUFFIX_RE = /[-_.\s]+(?:icon|ico|ic)$/iu;

const DENSITY_SUFFIX_RE =
  /(?:[-_\s]*@[1-4](?:\.5)?x|[-_\s]+(?:mdpi|hdpi|xhdpi|xxhdpi|xxxhdpi))$/iu;
const UNIT_SIZE_SUFFIX_RE =
  /(?:[-_\s]+(?:\d+x\d+|\d+(?:px|dp|pt))|(?<=[a-z])\d+(?:px|dp|pt))$/iu;
const UNIT_SIZE_PREFIX_RE = /^(?:\d+x\d+|\d+(?:px|dp|pt))[-_.\s]+/iu;
const BARE_SIZE_SUFFIX_RE = /[-_\s]+(\d+)$/u;
const BARE_SIZE_PREFIX_RE = /^(\d+)[-_.\s]+(?=[a-z])/iu;

const ICON_SIZE_SET = new Set([
  8, 10, 12, 14, 15, 16, 18, 20, 22, 24, 28, 30, 32, 36, 40, 44, 48, 56, 60, 64,
  72, 80, 96, 100, 120, 128, 144, 152, 160, 180, 192, 256, 384, 512, 1024,
]);

// Only strip unambiguous duplicate tags (bracketed `(1)` / `(copy)`, numbered `copy 2`,
// or Windows localized `— копия`) so UI icons like `file-copy.svg` remain intact.
const COPY_PAREN_SUFFIX_RE =
  /\s*[([](?:\d+|copy(?:\s*\d+)?|копия(?:\s*\d+)?)[)\]]$/iu;
const COPY_NUMBERED_SUFFIX_RE = /[-_\s]+copy[-_\s]+\d+$/iu;
const COPY_RU_SUFFIX_RE = /\s*[—–-]+\s*копия(?:\s*\d+)?$/iu;
const COMBINING_MARKS_RE = /\p{M}+/gu;
const JUNK_CHARS_RE = /[^\p{L}\p{N}\-_\s.]/gu;
const SEP_RUN_RE = /[-_\s]+/gu;
const MULTI_DOT_RE = /\.{2,}/gu;
const TRIM_SEP_RE = /^[-_\s.]+|[-_\s.]+$/gu;

// Protect Cyrillic letters whose NFKD decomposition uses combining marks (`й`, `ё`)
// so stripping Latin diacritics never corrupts Russian icon names.
const CYRILLIC_COMPOSED_RE = /[йёЙЁ]/gu;
const CYRILLIC_PLACEHOLDERS = new Map([
  ["й", "\uE001"],
  ["ё", "\uE002"],
  ["Й", "\uE003"],
  ["Ё", "\uE004"],
]);
const PLACEHOLDER_RESTORE_RE = /[\uE001-\uE004]/gu;
const PLACEHOLDER_TO_CYRILLIC = new Map([
  ["\uE001", "й"],
  ["\uE002", "ё"],
  ["\uE003", "Й"],
  ["\uE004", "Ё"],
]);

const extractFigmaVariantName = (value) => {
  if (!value.includes(",")) {
    return value.replace(FIGMA_VARIANT_PREFIX_RE, "");
  }

  const parts = value
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  let namedValue = "";
  let fallbackValue = "";

  for (const part of parts) {
    const match = FIGMA_KV_PAIR_RE.exec(part);
    if (!match) {
      fallbackValue = part;
      continue;
    }
    const key = match[1].trim().toLowerCase();
    const val = match[2].trim();
    if (FIGMA_NAME_KEYS.has(key) && val) {
      namedValue = val;
      break;
    }
    if (!FIGMA_SKIP_KEYS.has(key) && val) {
      fallbackValue = val;
    }
  }

  return (
    namedValue || fallbackValue || value.replace(FIGMA_VARIANT_PREFIX_RE, "")
  );
};

const stripPathsAndPrefixes = (value) => {
  let result = value.replace(FIGMA_PATH_PREFIX_RE, "");
  result = extractFigmaVariantName(result);
  const withoutPrefix = result.replace(COMMON_ICON_PREFIX_RE, "");
  result = withoutPrefix.trim() ? withoutPrefix : result;
  const withoutSuffix = result.replace(COMMON_ICON_SUFFIX_RE, "");
  return withoutSuffix.trim() ? withoutSuffix : result;
};

const stripSizeTokens = (value) => {
  let result = value;
  let changed = true;

  while (changed) {
    changed = false;
    const prev = result;

    result = result
      .replace(DENSITY_SUFFIX_RE, "")
      .replace(UNIT_SIZE_SUFFIX_RE, "")
      .replace(UNIT_SIZE_PREFIX_RE, "");

    const suffixMatch = BARE_SIZE_SUFFIX_RE.exec(result);
    if (suffixMatch && ICON_SIZE_SET.has(Number(suffixMatch[1]))) {
      result = result.slice(0, suffixMatch.index);
    }

    const prefixMatch = BARE_SIZE_PREFIX_RE.exec(result);
    if (prefixMatch && ICON_SIZE_SET.has(Number(prefixMatch[1]))) {
      result = result.slice(prefixMatch[0].length);
    }

    changed = result !== prev && result.trim().length > 0;
  }

  return result.trim() ? result : value;
};

const stripCopyTags = (value) => {
  let result = value;
  let changed = true;

  while (changed) {
    const prev = result;
    result = result
      .replace(COPY_PAREN_SUFFIX_RE, "")
      .replace(COPY_NUMBERED_SUFFIX_RE, "")
      .replace(COPY_RU_SUFFIX_RE, "");
    changed = result !== prev && result.trim().length > 0;
  }

  return result.trim() ? result : value;
};

const stripJunkChars = (value) => {
  const protectedVal = value.replace(
    CYRILLIC_COMPOSED_RE,
    (ch) => CYRILLIC_PLACEHOLDERS.get(ch) ?? ch
  );
  const normalized = protectedVal
    .normalize("NFKD")
    .replace(COMBINING_MARKS_RE, "")
    .replace(
      PLACEHOLDER_RESTORE_RE,
      (ch) => PLACEHOLDER_TO_CYRILLIC.get(ch) ?? ch
    )
    .replace(JUNK_CHARS_RE, " ");

  return normalized.trim() ? normalized : value;
};

const collapseSeparators = (value) =>
  value
    .replace(MULTI_DOT_RE, ".")
    .replace(SEP_RUN_RE, (run) => {
      if (run.includes("-")) {
        return "-";
      }
      if (run.includes("_")) {
        return "_";
      }
      return " ";
    })
    .replace(TRIM_SEP_RE, "");

/**
 * Cleans common Figma / design-tool export artifacts from a base icon name.
 */
export const cleanIconName = (baseName, options = {}) => {
  const original = String(baseName ?? "");
  let result = original;

  if (options.stripFigmaPaths) {
    result = stripPathsAndPrefixes(result);
  }

  let passChanged = Boolean(options.stripJunk || options.stripSizes);
  while (passChanged) {
    const prev = result;
    if (options.stripJunk) {
      result = stripCopyTags(result);
    }
    if (options.stripSizes) {
      result = stripSizeTokens(result);
    }
    passChanged = result !== prev;
  }

  if (options.stripJunk) {
    result = stripJunkChars(result);
  }

  if (options.trimSpaces) {
    result = collapseSeparators(result);
  }

  return result.trim() ? result : original;
};
