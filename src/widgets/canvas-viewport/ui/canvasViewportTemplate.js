import { getPasteShortcutLabel } from "../../../shared/lib/index.js";
import { renderPromptPill } from "../../../shared/ui/index.js";

export const canvasViewportTemplate = `
        <section class="viewport-area" id="viewportArea">
          <div class="pan-zoom-container" id="panZoomContainer">
            <div
              class="canvas-transform-group artboard-stage"
              id="canvasTransformGroup"
            >
              <div class="stage-container" id="stageContainer">
                <svg
                  class="master-svg crisp-stroke"
                  id="masterSvg"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <g id="layerGrid"></g>
                  <g id="layerKeylines"></g>
                  <g id="layerArtwork"></g>
                  <g id="layerQaOverlay"></g>
                </svg>
              </div>
            </div>
          </div>

          <!-- Floating Canvas Empty Prompt -->
          ${renderPromptPill({
            id: "viewportEmptyState",
            shortcut: getPasteShortcutLabel(),
            className: "is-hidden",
          })}

          <!-- Floating HUD Pills Left -->
          <div class="viewport-hud-left">
            <div class="floating-hud-pill">
              <button
                aria-pressed="true"
                class="ui-interactive-tonal inspect-btn active"
                data-tooltip="Show or hide artboard background"
                id="btnSurfaceMode"
                type="button"
              >
                <span>BG: On</span>
              </button>
            </div>
            <div class="floating-hud-pill is-hidden">
              <button
                aria-pressed="false"
                class="ui-interactive-tonal inspect-btn is-hidden"
                data-tooltip="Make icon semi-transparent over grid"
                id="btnDiffMode"
                type="button"
              >
                <span>X-Ray</span>
              </button>
            </div>
            <div class="floating-hud-pill is-hidden">
              <div
                aria-label="Icon color mode"
                class="ui-segmented ui-segmented--pill ui-segmented--hud is-hidden"
                id="artColorSegment"
                role="radiogroup"
              >
                <button
                  aria-checked="true"
                  class="ui-segment-item ui-segmented__btn ui-segmented__btn--xs is-active"
                  data-tooltip="Original SVG colors"
                  id="btnColorOriginal"
                  role="radio"
                  type="button"
                >
                  Original
                </button>
                <button
                  aria-checked="false"
                  class="ui-segment-item ui-segmented__btn ui-segmented__btn--xs"
                  data-tooltip="Theme monochrome"
                  id="btnColorMono"
                  role="radio"
                  type="button"
                >
                  Mono
                </button>
                <button
                  aria-checked="false"
                  class="ui-segment-item ui-segmented__btn ui-segmented__btn--xs"
                  data-tooltip="High-contrast tint over grid"
                  id="btnColorContrast"
                  role="radio"
                  type="button"
                >
                  Contrast
                </button>
              </div>
            </div>
          </div>

          <!-- Floating HUD Pill Right -->
          <div
            aria-label="Zoom mode"
            class="floating-hud-pill viewport-hud-right"
            role="group"
          >
            <button
              class="ui-interactive-tonal inspect-btn ui-zoom-pct font-mono tnum"
              data-tooltip="Reset to 100% (1:1)"
              id="btnZoom100"
              type="button"
            >
              1600%
            </button>
            <button
              class="ui-interactive-tonal inspect-btn active"
              data-tooltip="Fit artboard to viewport"
              id="btnZoomFit"
              type="button"
            >
              Fit
            </button>
          </div>
        </section>
`;
