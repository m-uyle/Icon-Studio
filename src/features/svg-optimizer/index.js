export { renderCanvasDiff, renderRasterizedSvg } from "./model/canvasDiff.js";
export { formatBytes, getIconSourceSvg, optimizeSvg } from "./model/engine.js";
export {
  parseViewBoxString,
  sanitizeSvgForPreview,
} from "./model/geometryParser.js";
export {
  buildBoundsOverlayMarkup,
  buildNodesOverlayMarkup,
  buildOutlineMarkup,
  buildSizesMatrixMarkup,
} from "./model/inspectorOverlays.js";
export { DEFAULT_OPTIMIZE_OPTIONS } from "./model/presets.js";
export { detectSmartStageBg } from "./model/smartBg.js";
export { initCodeEditorPane } from "./ui/CodeEditorPane.js";
export { initOptimizeRulesPanel } from "./ui/OptimizeRulesPanel.js";
