import { renderIcon } from "../../../shared/ui/index.js";

const TOGGLE_MODES = [
  { key: "outline", label: "Outline" },
  { key: "sizes", label: "Sizes" },
  { key: "bounds", label: "Bounds" },
  { key: "diff", label: "Diff" },
];

const buildToggleButtons = () =>
  TOGGLE_MODES.map(
    (m) =>
      `<button aria-pressed="false" class="ui-segment-item ui-segmented__btn ui-segmented__btn--xs opt-toggle-btn" data-opt-toggle="${m.key}" type="button">${m.label}</button>`
  ).join("");

export const optimizeDashboardTemplate = `
  <section aria-label="SVG Optimizer Workspace" class="optimize-area ui-scroll is-hidden" id="optimizeArea">
    <div class="matrix-empty-prompt is-hidden" id="optEmptyState">
      <button class="ui-btn ui-btn--lg" id="btnOptLoadSamples" type="button">
        Try demo icons
      </button>
    </div>

    <div class="opt-workspace" id="optWorkspace">
      <div class="opt-toolbar">
        <div class="opt-toolbar__group">
          <div class="floating-hud-pill opt-diff-size-hud" id="optDiffSizeWrap">
            <div class="opt-diff-size-dropdown" id="optDiffSizeDropdown"></div>
          </div>

          <div class="floating-hud-pill opt-bg-hud">
            <div class="opt-bg-dropdown" id="optBgDropdown"></div>
            <label class="opt-bg-swatch is-hidden" data-tooltip="Custom background color" id="optCustomBgWrap">
              <input aria-label="Custom background color" id="optCustomBgInput" type="color" value="#f3f4f6">
            </label>
          </div>

          <div class="floating-hud-pill">
            <div aria-label="Inspector mode" class="ui-segmented ui-segmented--pill ui-segmented--hud" role="group">
              ${buildToggleButtons()}
            </div>
          </div>

          <span class="opt-diff-meta font-mono tnum is-hidden" id="optDiffBadge"></span>
        </div>

        <div class="floating-hud-pill opt-zoom-hud" role="group" aria-label="Preview zoom">
          <button
            class="ui-interactive-tonal inspect-btn ui-zoom-pct font-mono tnum"
            data-opt-zoom="100"
            data-tooltip="Reset to 100% (1:1)"
            id="btnOptZoomPct"
            type="button"
          >100%</button>
          <button
            class="ui-interactive-tonal inspect-btn active opt-zoom-fit"
            data-opt-zoom="fit"
            data-tooltip="Fit to card"
            id="btnOptZoomFit"
            type="button"
          >Fit</button>
        </div>
      </div>

      <div class="opt-cards" id="optCardsGrid">
        <article class="opt-card">
          <div class="opt-stage" data-bg="grid" id="optStageSource">
            <span class="opt-stage__label">Source</span>
            <div class="opt-stage__transform" id="optTransformSource">
              <div class="opt-stage__artwork" id="optPreviewSource"></div>
              <canvas class="opt-diff-canvas is-hidden" id="optSourceDiffCanvas"></canvas>
              <div class="opt-stage__overlay" id="optOverlaySource"></div>
            </div>
          </div>
          <div class="opt-card__code" id="optEditorSource"></div>
        </article>

        <article class="opt-card">
          <div class="opt-stage" data-bg="grid" id="optStageResult">
            <span class="opt-stage__label" id="optResultLabel">Optimized</span>
            <button
              aria-label="Hold to compare with Source SVG"
              class="opt-peek-btn"
              data-tooltip="Hold to peek Source"
              id="btnOptPeekSource"
              type="button"
            >
              <span class="opt-peek-btn__eye">${renderIcon("eye")}</span>
              <span class="opt-peek-btn__eye-off is-hidden">${renderIcon("eyeOff")}</span>
            </button>
            <div class="opt-stage__transform" id="optTransformResult">
              <div class="opt-stage__artwork" id="optPreviewResult"></div>
              <canvas class="opt-diff-canvas is-hidden" id="optDiffCanvas"></canvas>
              <div class="opt-stage__overlay" id="optOverlayResult"></div>
            </div>
          </div>
          <div class="opt-card__code" id="optEditorResult"></div>
        </article>
      </div>

      <div class="opt-metrics-line font-mono tnum" id="optMetricsStrip">
        <span class="opt-metrics-line__size">
          <span class="opt-metrics-line__part" id="optMetricOrig">—</span>
          <span class="opt-metrics-line__arrow" aria-hidden="true">→</span>
          <span class="opt-metrics-line__part is-strong" id="optMetricOpt">—</span>
          <span class="opt-metrics-line__saved" id="optMetricSaved">—</span>
        </span>
        <span class="opt-metrics-line__meta">
          <span>Elements</span>
          <span class="opt-metrics-line__part" id="optMetricElementsOrig">—</span>
          <span class="opt-metrics-line__arrow" aria-hidden="true">→</span>
          <span class="opt-metrics-line__part is-strong" id="optMetricElementsOpt">—</span>
        </span>
        <span class="opt-metrics-line__meta">
          <span>Nodes</span>
          <span class="opt-metrics-line__part" id="optMetricNodesOrig">—</span>
          <span class="opt-metrics-line__arrow" aria-hidden="true">→</span>
          <span class="opt-metrics-line__part is-strong" id="optMetricNodesOpt">—</span>
        </span>
        <span class="opt-metrics-line__meta">
          <span>Paths</span>
          <span class="opt-metrics-line__part" id="optMetricPathsOrig">—</span>
          <span class="opt-metrics-line__arrow" aria-hidden="true">→</span>
          <span class="opt-metrics-line__part is-strong" id="optMetricPathsOpt">—</span>
        </span>
      </div>
    </div>
  </section>
`;
