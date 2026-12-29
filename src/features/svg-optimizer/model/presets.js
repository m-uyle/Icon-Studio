export const DEFAULT_OPTIMIZE_OPTIONS = {
  precision: 2,
  multipass: true,
  colorAlpha: true,
  currentColor: false,
  dedupGradients: true,
  removeDimensions: false,
  ensureViewBox: true,
  paths: true,
  hvConvert: true,
  collinear: true,
  smoothCurves: true,
  relativePaths: true,
  convertShapes: false,
  compactShapes: true,
  ellipseToCircle: true,
  mergePaths: false,
  bakeTransforms: true,
  styleToAttrs: false,
  sortAttrs: true,
  collapseGroups: true,
  shortIds: true,
  cssAst: true,
  emptyGroups: true,
  unusedDefs: true,
  editorJunk: true,
  mergeStyles: true,
  sortDefs: true,
  emptyAttrs: true,
  emptyText: true,
  hidden: false,
  sanitize: true,
  removeTitleDesc: false,
  animations: false,
  metadata: true,
  comments: true,
  namespaces: true,
  uselessStrokeFill: true,
  rasterImages: false,
  removeXmlns: false,
  a11yDecorative: false,
};

export const LEVEL_PRESETS = {
  safe: {
    label: "Safe",
    overrides: {
      precision: 3,
      multipass: false,
      dedupGradients: false,
      removeDimensions: false,
      ensureViewBox: true,
      paths: true,
      hvConvert: false,
      collinear: false,
      smoothCurves: false,
      relativePaths: false,
      convertShapes: false,
      compactShapes: false,
      ellipseToCircle: false,
      mergePaths: false,
      bakeTransforms: false,
      styleToAttrs: false,
      sortAttrs: true,
      collapseGroups: false,
      shortIds: false,
      cssAst: false,
      emptyGroups: true,
      unusedDefs: false,
      editorJunk: true,
      mergeStyles: false,
      sortDefs: false,
      emptyAttrs: true,
      emptyText: true,
      hidden: false,
      sanitize: true,
      removeTitleDesc: false,
      animations: false,
      metadata: true,
      comments: true,
      namespaces: true,
      uselessStrokeFill: false,
      rasterImages: false,
      removeXmlns: false,
    },
  },
  balanced: {
    label: "Balanced",
    overrides: { ...DEFAULT_OPTIMIZE_OPTIONS },
  },
  max: {
    label: "Max",
    overrides: {
      ...DEFAULT_OPTIMIZE_OPTIONS,
      precision: 0,
      removeDimensions: true,
      convertShapes: true,
      mergePaths: true,
      styleToAttrs: true,
      hidden: true,
      removeTitleDesc: true,
      animations: true,
      rasterImages: true,
    },
  },
};

export const OPTION_SECTIONS = [
  {
    id: "color",
    title: "Color Engine",
    items: [
      { key: "colorAlpha", label: "8-Digit Hex / Alpha Minifier" },
      { key: "currentColor", label: "Auto currentColor (Monochrome)" },
      { key: "dedupGradients", label: "Deduplicate Gradients & Defs" },
    ],
  },
  {
    id: "geometry",
    title: "Geometry",
    items: [
      { key: "removeDimensions", label: "Remove Dimensions (width/height)" },
      { key: "ensureViewBox", label: "Ensure viewBox (Generate if missing)" },
      { key: "paths", label: "Compress Path Curves" },
      { key: "hvConvert", label: "H / V Line Optimization" },
      { key: "collinear", label: "Collinear Point Reduction" },
      { key: "smoothCurves", label: "Smooth Curves (C→S, Q→T)" },
      { key: "relativePaths", label: "Shorter Coordinates (Rel/Abs)" },
      { key: "convertShapes", label: "Shapes to Paths" },
      { key: "compactShapes", label: "Cost-Based Shape Choice" },
      { key: "ellipseToCircle", label: "Convert Ellipse to Circle" },
      { key: "mergePaths", label: "Merge Compatible Paths" },
      { key: "bakeTransforms", label: "Bake Transforms into Paths" },
    ],
  },
  {
    id: "structure",
    title: "Structure & CSS",
    items: [
      { key: "styleToAttrs", label: "Convert Style to Attributes" },
      { key: "sortAttrs", label: "Sort Attributes (GZIP Booster)" },
      { key: "collapseGroups", label: "Collapse & Flatten Groups" },
      { key: "shortIds", label: "Minify Element IDs" },
      { key: "cssAst", label: "Minify Styles & CSS" },
      { key: "emptyGroups", label: "Remove Empty Groups" },
      { key: "unusedDefs", label: "Prune Unused Defs" },
      { key: "editorJunk", label: "Strip Editor Metadata" },
      { key: "mergeStyles", label: "Merge Multiple Styles" },
      { key: "sortDefs", label: "Sort Defs Children" },
      { key: "emptyAttrs", label: "Remove Empty Attributes" },
      { key: "emptyText", label: "Remove Empty Text Nodes" },
      { key: "hidden", label: "Remove Hidden Elements" },
    ],
  },
  {
    id: "cleanup",
    title: "Cleanup & Security",
    items: [
      { key: "sanitize", label: "Sanitize Active Content & URLs" },
      { key: "removeTitleDesc", label: "Remove Title & Desc" },
      { key: "animations", label: "Strip SMIL Animations" },
      { key: "metadata", label: "Remove Metadata & Prolog" },
      { key: "comments", label: "Remove Comments" },
      { key: "namespaces", label: "Prune Unused Namespaces" },
      { key: "uselessStrokeFill", label: "Remove Useless Stroke & Fill" },
      { key: "rasterImages", label: "Remove Raster Images" },
      { key: "removeXmlns", label: "Remove xmlns (Inline SVG)" },
      { key: "a11yDecorative", label: "Add Decorative A11y Attrs" },
    ],
  },
];

export const PRECISION_VALUES = [0, 1, 2, 3, 4];

const matchesOverrides = (options, overrides) => {
  for (const [key, value] of Object.entries(overrides)) {
    if (options[key] !== value) {
      return false;
    }
  }
  return true;
};

export const applyLevelPreset = (levelKey) => {
  const preset = LEVEL_PRESETS[levelKey] || LEVEL_PRESETS.balanced;
  return { ...DEFAULT_OPTIMIZE_OPTIONS, ...preset.overrides };
};

export const detectActiveLevel = (options) => {
  for (const [key, preset] of Object.entries(LEVEL_PRESETS)) {
    if (matchesOverrides(options, preset.overrides)) {
      return key;
    }
  }
  return null;
};
