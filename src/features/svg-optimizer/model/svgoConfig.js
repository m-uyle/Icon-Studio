/**
 * Maps optimizer UI options to an SVGO v4 browser plugin configuration.
 */
export const buildSvgoConfig = (options) => {
  const precision = Number.isFinite(options.precision) ? options.precision : 2;

  const presetOverrides = {
    removeDoctype: Boolean(options.metadata),
    removeXMLProcInst: Boolean(options.metadata),
    removeComments: Boolean(options.comments),
    removeMetadata: Boolean(options.metadata),
    removeEditorsNSData: Boolean(options.editorJunk),
    removeEmptyAttrs: Boolean(options.emptyAttrs),
    removeHiddenElems: Boolean(options.hidden),
    removeEmptyText: Boolean(options.emptyText),
    removeEmptyContainers: Boolean(options.emptyGroups),
    minifyStyles: Boolean(options.cssAst),
    mergeStyles: Boolean(options.mergeStyles),
    collapseGroups: Boolean(options.collapseGroups),
    sortDefsChildren: Boolean(options.sortDefs),
    removeUselessStrokeAndFill: Boolean(options.uselessStrokeFill),
    removeUnusedNS: Boolean(options.namespaces),
    cleanupIds: options.shortIds ? { minify: true, remove: true } : false,
    convertColors: options.colorAlpha
      ? {
          names2hex: true,
          rgb2hex: true,
          shorthex: true,
          shortname: true,
          convertCase: "lower",
        }
      : false,
    convertEllipseToCircle: Boolean(options.ellipseToCircle),
    convertTransform: options.bakeTransforms
      ? { floatPrecision: precision }
      : false,
    convertPathData: options.paths
      ? {
          floatPrecision: precision,
          transformPrecision: Math.max(precision, 2),
          makeArcs: options.compactShapes
            ? { threshold: 2.5, tolerance: 0.5 }
            : false,
          straightCurves: Boolean(options.collinear),
          lineShorthands: Boolean(options.hvConvert),
          curveSmoothShorthands: Boolean(options.smoothCurves),
          utilizeAbsolute: !options.relativePaths,
        }
      : false,
    mergePaths: Boolean(options.mergePaths),
    convertShapeToPath: options.convertShapes
      ? { convertArcs: true, floatPrecision: precision }
      : false,
    removeUnknownsAndDefaults: {
      keepDataAttrs: !options.editorJunk,
      keepAriaAttrs: true,
      keepRoleAttr: true,
    },
  };

  const plugins = [
    {
      name: "preset-default",
      params: {
        overrides: presetOverrides,
      },
    },
  ];

  if (options.sanitize) {
    plugins.push("removeScripts");
  }
  if (options.removeDimensions) {
    plugins.push("removeDimensions");
  }
  if (options.removeTitleDesc) {
    plugins.push("removeTitle", "removeDesc");
  }
  if (options.sortAttrs) {
    plugins.push("sortAttrs");
  }
  if (options.styleToAttrs) {
    plugins.push("convertStyleToAttrs");
  }
  if (options.rasterImages) {
    plugins.push("removeRasterImages");
  }
  if (options.removeXmlns) {
    plugins.push("removeXMLNS");
  }

  return {
    multipass: Boolean(options.multipass),
    floatPrecision: precision,
    plugins,
  };
};
