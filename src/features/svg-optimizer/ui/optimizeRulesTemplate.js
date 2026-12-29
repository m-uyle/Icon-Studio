import { renderCheckbox, renderIcon } from "../../../shared/ui/index.js";
import {
  LEVEL_PRESETS,
  OPTION_SECTIONS,
  PRECISION_VALUES,
} from "../model/presets.js";

const buildLevelButtons = () =>
  Object.entries(LEVEL_PRESETS)
    .map(
      ([key, preset]) =>
        `<button class="ui-segment-item ui-segmented__btn ui-segmented__btn--xs opt-preset-btn" data-level="${key}" type="button">${preset.label}</button>`
    )
    .join("");

const buildPrecisionButtons = () =>
  PRECISION_VALUES.map(
    (val) =>
      `<button class="ui-segment-item ui-segmented__btn ui-segmented__btn--xs opt-precision-btn" data-precision="${val}" type="button">${val}</button>`
  ).join("");

const buildOptionSections = () =>
  OPTION_SECTIONS.map(
    (section) => `
      <section class="opt-rules-section is-collapsed" data-section="${section.id}">
        <button
          aria-expanded="false"
          class="opt-rules-section__header"
          data-section-toggle="${section.id}"
          type="button"
        >
          <span class="opt-rules-section__title">${section.title}</span>
          <span class="opt-rules-section__meta">
            <span class="opt-rules-section__count font-mono tnum" data-section-count="${section.id}">0/${section.items.length}</span>
            <span class="opt-rules-section__chevron" aria-hidden="true">${renderIcon("chevronDown")}</span>
          </span>
        </button>
        <div class="opt-rules-section__body" data-section-body="${section.id}">
          ${section.items
            .map(
              (item) => `
                <div class="opt-rule-row">
                  ${renderCheckbox({
                    id: `optRule-${item.key}`,
                    name: `optRule-${item.key}`,
                    label: item.label,
                    value: item.key,
                  })}
                </div>`
            )
            .join("")}
        </div>
      </section>`
  ).join("");

export const optimizeRulesTemplate = `
  <div class="opt-rules">
    <div class="opt-rules__group">
      <div class="opt-rules__group-header">
        <span class="opt-rules__group-title">Preset</span>
        <span class="opt-rules__modified is-hidden" id="optPresetModified">Custom</span>
      </div>

      <div aria-label="Optimization preset" class="ui-segmented ui-segmented--compact opt-rules__segment" role="group">
        ${buildLevelButtons()}
      </div>
    </div>

    <div class="ui-divider"></div>

    <div class="opt-rules__group">
      <div class="opt-rules__group-header">
        <span class="opt-rules__group-title">Precision</span>
        ${renderCheckbox({
          id: "optRule-multipass",
          name: "optRule-multipass",
          label: "Multipass",
          value: "multipass",
          checked: true,
        })}
      </div>
      <div aria-label="Decimal precision" class="ui-segmented ui-segmented--compact opt-rules__segment" role="group">
        ${buildPrecisionButtons()}
      </div>
    </div>

    <div class="ui-divider"></div>

    <div class="opt-rules__sections ui-scroll">
      ${buildOptionSections()}
    </div>

    <div class="opt-rules__cta-row">
      <button class="ui-btn ui-btn--primary ui-btn--lg opt-rules__primary-btn" id="btnOptimizeActive" type="button">
        Optimize
      </button>
    </div>
  </div>
`;
