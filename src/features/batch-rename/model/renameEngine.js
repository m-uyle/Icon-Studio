/**
 * Pure batch-rename pipeline for icon filenames (operates on base names without `.svg`).
 * Execution order: Cleanup -> Find & Replace -> Case -> Prefix & Suffix -> Counter.
 */

import { stripSvgExtension } from "../../../shared/lib/index.js";
import { cleanIconName } from "./cleanupRules.js";

const WORD_SPLIT_RE = /[^\p{L}\p{N}]+/u;
const CAMEL_BOUNDARY_RE = /([\p{Ll}\p{N}])(\p{Lu})/gu;
const ACRONYM_BOUNDARY_RE = /(\p{Lu}+)(\p{Lu}\p{Ll})/gu;
const REGEX_ESCAPE_RE = /[.*+?^${}()|[\]\\]/gu;
const INVALID_CHARS_RE = /[/\\?*:<>"|]/gu;
const PATH_TRAVERSAL_RE = /\.\./gu;

// Reject patterns with nested quantifiers or extreme length to prevent catastrophic ReDoS.
const MAX_REGEX_LENGTH = 200;
const NESTED_QUANTIFIER_RE =
  /\([^()]*[+*][^()]*\)[+*{]|\(\?[^)]*[+*][^)]*\)[+*{]/u;

export const DEFAULT_RENAME_RULES = Object.freeze({
  find: "",
  replace: "",
  useRegex: false,
  caseSensitive: false,
  stripFigmaPaths: false,
  stripSizes: false,
  stripJunk: false,
  trimSpaces: false,
  caseMode: "keep",
  prefix: "",
  suffix: "",
  counterMode: "none",
  counterStart: 1,
  counterStep: 1,
  counterPad: 2,
});

const parseBoundedInt = (raw, fallback, min, max) => {
  if (
    raw === null ||
    raw === undefined ||
    raw === "" ||
    typeof raw === "boolean"
  ) {
    return fallback;
  }
  const num = Number(raw);
  if (!Number.isFinite(num)) {
    return fallback;
  }
  return Math.max(min, Math.min(max, Math.trunc(num)));
};

/**
 * Splits an icon name into normalized lowercase word tokens.
 */
const tokenizeName = (value) =>
  String(value ?? "")
    .replace(ACRONYM_BOUNDARY_RE, "$1 $2")
    .replace(CAMEL_BOUNDARY_RE, "$1 $2")
    .split(WORD_SPLIT_RE)
    .filter(Boolean)
    .map((part) => part.toLowerCase());

/**
 * Converts a base icon name into the requested casing format.
 */
const transformCase = (baseName, caseMode) => {
  if (!caseMode || caseMode === "keep") {
    return baseName;
  }

  const words = tokenizeName(baseName);
  if (words.length === 0) {
    return baseName;
  }

  if (caseMode === "kebab") {
    return words.join("-");
  }
  if (caseMode === "snake") {
    return words.join("_");
  }
  if (caseMode === "pascal") {
    return words
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join("");
  }
  if (caseMode === "camel") {
    const [first, ...rest] = words;
    return [
      first,
      ...rest.map((word) => word.charAt(0).toUpperCase() + word.slice(1)),
    ].join("");
  }
  return baseName;
};

/**
 * Builds a reusable matcher for Find & Replace, reporting invalid or unsafe regex patterns.
 * Uses a literal `replaceAll` fast path when matching plain case-sensitive text.
 */
export const compileFindPattern = (find, useRegex, caseSensitive) => {
  if (!find) {
    return { regex: null, literal: null, error: null };
  }

  if (!useRegex) {
    if (caseSensitive) {
      return { regex: null, literal: find, error: null };
    }
    const escaped = find.replace(REGEX_ESCAPE_RE, "\\$&");
    // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp
    return { regex: new RegExp(escaped, "giu"), literal: null, error: null };
  }

  if (find.length > MAX_REGEX_LENGTH) {
    return {
      regex: null,
      literal: null,
      error: `Regex exceeds ${MAX_REGEX_LENGTH} chars`,
    };
  }
  if (NESTED_QUANTIFIER_RE.test(find)) {
    return {
      regex: null,
      literal: null,
      error: "Unsafe nested quantifier",
    };
  }

  const flags = caseSensitive ? "gu" : "giu";
  try {
    // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp
    return { regex: new RegExp(find, flags), literal: null, error: null };
  } catch {
    return { regex: null, literal: null, error: "Invalid regex" };
  }
};

const formatCounter = (indexInSelection, rules) => {
  const start = parseBoundedInt(rules.counterStart, 1, 0, 9999);
  const step = parseBoundedInt(rules.counterStep, 1, 1, 100);
  const pad = parseBoundedInt(rules.counterPad, 2, 1, 6);
  const num = start + indexInSelection * step;
  return String(num).padStart(pad, "0");
};

const sanitizeBase = (value) =>
  String(value ?? "")
    .replace(INVALID_CHARS_RE, "_")
    .replace(PATH_TRAVERSAL_RE, "_")
    .trim();

const getCounterSeparator = (caseMode) => {
  if (caseMode === "snake") {
    return "_";
  }
  if (caseMode === "camel" || caseMode === "pascal") {
    return "";
  }
  return "-";
};

const applyCounter = (name, indexInSelection, rules) => {
  if (rules.counterMode !== "prefix" && rules.counterMode !== "suffix") {
    return name;
  }
  const num = formatCounter(indexInSelection, rules);
  if (!name) {
    return num;
  }
  const sep = getCounterSeparator(rules.caseMode);
  if (rules.counterMode === "prefix") {
    const tail =
      rules.caseMode === "camel"
        ? name.charAt(0).toUpperCase() + name.slice(1)
        : name;
    return `${num}${sep}${tail}`;
  }
  return `${name}${sep}${num}`;
};

/**
 * Applies the full rename pipeline to a single base name.
 * Falls back to the original base name if transformations produce an empty string.
 */
export const applyRenamePipeline = (
  baseName,
  indexInSelection,
  rules,
  compiledPattern = null
) => {
  const fallback = stripSvgExtension(baseName);
  const pattern =
    compiledPattern ??
    compileFindPattern(rules.find, rules.useRegex, rules.caseSensitive);

  let next = cleanIconName(fallback, rules);

  if (pattern.literal !== null) {
    next = next.replaceAll(pattern.literal, rules.replace ?? "");
  } else if (pattern.regex) {
    next = next.replace(pattern.regex, rules.replace ?? "");
  }

  next = transformCase(next, rules.caseMode);

  const prefix = rules.prefix ?? "";
  const suffix = rules.suffix ?? "";
  next = `${prefix}${next}${suffix}`;

  next = applyCounter(next, indexInSelection, rules);

  const sanitized = sanitizeBase(next);
  return sanitized || fallback;
};

/**
 * Returns a Set of lowercase base names appearing more than once.
 */
export const findDuplicateBaseNames = (items) => {
  const counts = new Map();
  for (const item of items) {
    const key = stripSvgExtension(item.name).toLowerCase();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const duplicates = new Set();
  for (const [key, count] of counts) {
    if (count > 1) {
      duplicates.add(key);
    }
  }
  return duplicates;
};

/**
 * Computes deduplicated base names for colliding items by appending `-2`, `-3`, etc.
 * Returns a Map of `item.id -> nextBaseName` only for items that changed.
 */
export const resolveDuplicateBaseNames = (items) => {
  const used = new Set();
  const updates = new Map();

  for (const item of items) {
    const originalBase = stripSvgExtension(item.name);
    const lowerOriginal = originalBase.toLowerCase();

    if (!used.has(lowerOriginal)) {
      used.add(lowerOriginal);
      continue;
    }

    let suffixNum = 2;
    let candidate = `${originalBase}-${suffixNum}`;
    while (used.has(candidate.toLowerCase())) {
      suffixNum += 1;
      candidate = `${originalBase}-${suffixNum}`;
    }
    used.add(candidate.toLowerCase());
    updates.set(item.id, candidate);
  }

  return updates;
};
