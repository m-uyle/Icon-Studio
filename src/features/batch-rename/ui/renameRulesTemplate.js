import { renderCheckbox, renderIcon } from "../../../shared/ui/index.js";

const renderCounterScrubber = ({ id, key, label, min, max, initial }) => `
  <div class="rename-rules__num-field">
    <span class="rename-rules__field-label">${label}</span>
    <div
      aria-label="Counter ${label}"
      class="precision-scrubber ui-scrubber-surface geometry-scrubber rename-counter-scrubber"
      data-rename-scrubber="${key}"
      role="group"
    >
      <button
        aria-label="Decrease ${label}"
        class="ui-segment-item scrubber-step-btn"
        data-action="dec"
        tabindex="-1"
        type="button"
      >
        −
      </button>
      <div class="scrubber-display">
        <span class="scrubber-val tnum">${initial}</span>
      </div>
      <button
        aria-label="Increase ${label}"
        class="ui-segment-item scrubber-step-btn"
        data-action="inc"
        tabindex="-1"
        type="button"
      >
        +
      </button>
      <input
        aria-label="Counter ${label} Value"
        class="scrubber-input is-hidden"
        id="${id}"
        max="${max}"
        min="${min}"
        step="1"
        type="number"
      >
    </div>
  </div>
`;

export const renameRulesTemplate = `
  <section class="geometry-section">
    <div class="ui-row-between">
      <span class="geometry-section__title" data-tooltip="Runs after Cleanup, before Case">Find &amp; Replace</span>
      <div class="ui-chip-group">
        <button
          aria-pressed="false"
          class="ui-interactive-tonal ui-chip rename-flag-chip"
          data-tooltip="Match regular expression"
          id="renameFlagRegex"
          type="button"
        >
          .*
        </button>
        <button
          aria-pressed="false"
          class="ui-interactive-tonal ui-chip rename-flag-chip"
          data-tooltip="Case sensitive"
          id="renameFlagCase"
          type="button"
        >
          Aa
        </button>
      </div>
    </div>
    <div class="rename-rules__block">
      <div class="rename-rules__field">
        <label class="rename-rules__field-label" for="renameInputFind">Find</label>
        <input
          autocomplete="off"
          class="ui-field-surface rename-input"
          id="renameInputFind"
          placeholder="e.g. sample-"
          spellcheck="false"
          type="text"
        >
      </div>
      <div class="rename-rules__field">
        <label class="rename-rules__field-label" for="renameInputReplace">With</label>
        <input
          autocomplete="off"
          class="ui-field-surface rename-input"
          id="renameInputReplace"
          placeholder="Leave empty to remove"
          spellcheck="false"
          type="text"
        >
      </div>
      <p class="rename-rules__error is-hidden" id="renameRegexError" role="alert"></p>
      <button
        class="ui-btn ui-btn--primary rename-apply-btn"
        disabled
        id="btnRenameApplyFind"
        type="button"
      >
        Apply
      </button>
    </div>
  </section>

  <div class="ui-divider"></div>

  <section class="geometry-section">
    <span class="geometry-section__title">Prefix &amp; Suffix</span>
    <div class="rename-rules__two-col">
      <div class="rename-rules__field">
        <label class="rename-rules__field-label" for="renameInputPrefix">Pre</label>
        <input
          autocomplete="off"
          class="ui-field-surface rename-input"
          id="renameInputPrefix"
          placeholder="ic_"
          spellcheck="false"
          type="text"
        >
      </div>
      <div class="rename-rules__field">
        <label class="rename-rules__field-label" for="renameInputSuffix">Suf</label>
        <input
          autocomplete="off"
          class="ui-field-surface rename-input"
          id="renameInputSuffix"
          placeholder="_24"
          spellcheck="false"
          type="text"
        >
      </div>
    </div>
  </section>

  <div class="ui-divider"></div>

  <section class="geometry-section">
    <span class="geometry-section__title">Counter</span>
    <div
      aria-label="Counter position"
      class="ui-segmented ui-segmented--grid-3"
      role="radiogroup"
    >
      <button
        aria-checked="true"
        class="ui-segment-item ui-segmented__btn ui-segmented__btn--xs is-active"
        data-rename-counter="none"
        role="radio"
        type="button"
      >
        Off
      </button>
      <button
        aria-checked="false"
        class="ui-segment-item ui-segmented__btn ui-segmented__btn--xs"
        data-rename-counter="prefix"
        role="radio"
        type="button"
      >
        Prefix
      </button>
      <button
        aria-checked="false"
        class="ui-segment-item ui-segmented__btn ui-segmented__btn--xs"
        data-rename-counter="suffix"
        role="radio"
        type="button"
      >
        Suffix
      </button>
    </div>
    <div class="rename-rules__three-col is-hidden" id="renameCounterOptions">
      ${renderCounterScrubber({ id: "renameCounterStart", key: "counterStart", label: "Start", min: 0, max: 9999, initial: 1 })}
      ${renderCounterScrubber({ id: "renameCounterStep", key: "counterStep", label: "Step", min: 1, max: 100, initial: 1 })}
      ${renderCounterScrubber({ id: "renameCounterPad", key: "counterPad", label: "Digits", min: 1, max: 6, initial: 2 })}
    </div>
  </section>

  <div class="ui-divider"></div>

  <section class="geometry-section">
    <span class="geometry-section__title">Case</span>
    <div
      aria-label="Case conversion"
      class="ui-segmented rename-case-grid"
      role="radiogroup"
    >
      <button
        aria-checked="true"
        class="ui-segment-item ui-segmented__btn ui-segmented__btn--xs is-active"
        data-rename-case="keep"
        data-tooltip="Keep original case"
        role="radio"
        type="button"
      >
        Keep
      </button>
      <button
        aria-checked="false"
        class="ui-segment-item ui-segmented__btn ui-segmented__btn--xs"
        data-rename-case="kebab"
        data-tooltip="arrow-left"
        role="radio"
        type="button"
      >
        Kebab
      </button>
      <button
        aria-checked="false"
        class="ui-segment-item ui-segmented__btn ui-segmented__btn--xs"
        data-rename-case="snake"
        data-tooltip="arrow_left"
        role="radio"
        type="button"
      >
        Snake
      </button>
      <button
        aria-checked="false"
        class="ui-segment-item ui-segmented__btn ui-segmented__btn--xs"
        data-rename-case="camel"
        data-tooltip="arrowLeft"
        role="radio"
        type="button"
      >
        Camel
      </button>
      <button
        aria-checked="false"
        class="ui-segment-item ui-segmented__btn ui-segmented__btn--xs"
        data-rename-case="pascal"
        data-tooltip="ArrowLeft"
        role="radio"
        type="button"
      >
        Pascal
      </button>
    </div>
  </section>

  <div class="ui-divider"></div>

  <section class="geometry-section">
    <span class="geometry-section__title" data-tooltip="Runs first on original names">Cleanup</span>
    <div class="rename-rules__block">
      <div class="rename-rules__checks">
        ${renderCheckbox({
          id: "renameChkFigma",
          label: "Strip paths, variants & prefixes",
        })}
        ${renderCheckbox({
          id: "renameChkSizes",
          label: "Strip sizes (24px, _16, @2x)",
        })}
        ${renderCheckbox({
          id: "renameChkJunk",
          label: "Strip copy tags & junk chars",
        })}
        ${renderCheckbox({
          id: "renameChkTrim",
          label: "Trim & collapse separators",
        })}
      </div>
      <button
        class="ui-btn ui-btn--primary rename-apply-btn"
        disabled
        id="btnRenameApplyCleanup"
        type="button"
      >
        Apply
      </button>
    </div>
  </section>

  <div class="is-hidden" id="renameFixSection">
    <div class="ui-divider"></div>
    <section class="rename-rules__actions">
      <button
        class="ui-btn"
        id="btnRenameFixDuplicates"
        type="button"
      >
        ${renderIcon("alert")}
        <span>Auto-fix Duplicates</span>
      </button>
    </section>
  </div>
`;
