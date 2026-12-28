import { stripSvgExtension } from "../../../shared/lib/index.js";

const FIRST_NUMBER_RE = /\d+/u;

const extractFirstNumber = (name) => {
  const match = FIRST_NUMBER_RE.exec(name);
  return match ? Number(match[0]) : null;
};

const compareByName = (a, b, dir) => {
  const left = stripSvgExtension(dir === "asc" ? a.name : b.name);
  const right = stripSvgExtension(dir === "asc" ? b.name : a.name);
  return left.localeCompare(right, undefined, {
    numeric: true,
    sensitivity: "base",
  });
};

const compareByNumber = (a, b, dir) => {
  const baseA = stripSvgExtension(a.name);
  const baseB = stripSvgExtension(b.name);
  const numA = extractFirstNumber(baseA);
  const numB = extractFirstNumber(baseB);

  if (numA !== null && numB !== null && numA !== numB) {
    return dir === "num-asc" ? numA - numB : numB - numA;
  }
  if (numA !== null && numB === null) {
    return -1;
  }
  if (numA === null && numB !== null) {
    return 1;
  }
  return baseA.localeCompare(baseB, undefined, {
    numeric: true,
    sensitivity: "base",
  });
};

export const SORT_OPTIONS = [
  { value: "custom", label: "Custom" },
  { value: "asc", label: "A–Z" },
  { value: "desc", label: "Z–A" },
  { value: "num-asc", label: "0–9" },
  { value: "num-desc", label: "9–0" },
];

export const getSortComparator = (dir) => {
  if (dir === "asc" || dir === "desc") {
    return (a, b) => compareByName(a, b, dir);
  }
  if (dir === "num-asc" || dir === "num-desc") {
    return (a, b) => compareByNumber(a, b, dir);
  }
  return null;
};
