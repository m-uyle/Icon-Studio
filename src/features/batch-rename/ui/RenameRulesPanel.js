import { createImeEnterGuard } from "../../../shared/lib/index.js";
import {
  bindPrecisionScrubber,
  setButtonDisabled,
  syncSegmentedButtons,
} from "../../../shared/ui/index.js";
import {
  compileFindPattern,
  DEFAULT_RENAME_RULES,
} from "../model/renameEngine.js";
import { renameRulesTemplate } from "./renameRulesTemplate.js";

const FIND_KEYS = ["find", "replace", "useRegex", "caseSensitive"];
const CLEANUP_KEYS = [
  "stripFigmaPaths",
  "stripSizes",
  "stripJunk",
  "trimSpaces",
];
const COUNTER_SPECS = [
  { key: "counterStart", min: 0, max: 9999 },
  { key: "counterStep", min: 1, max: 100 },
  { key: "counterPad", min: 1, max: 6 },
];
const FLAG_SPECS = [
  { selector: "#renameFlagRegex", key: "useRegex" },
  { selector: "#renameFlagCase", key: "caseSensitive" },
];
const CLEANUP_SPECS = [
  { selector: "#renameChkFigma", key: "stripFigmaPaths" },
  { selector: "#renameChkSizes", key: "stripSizes" },
  { selector: "#renameChkJunk", key: "stripJunk" },
  { selector: "#renameChkTrim", key: "trimSpaces" },
];

const pickKeys = (source, keys) => {
  const out = {};
  for (const key of keys) {
    out[key] = source[key];
  }
  return out;
};

const isDifferent = (left, right, keys) =>
  keys.some((key) => left[key] !== right[key]);

/**
 * Right-inspector controller for batch-rename rules:
 * - Prefix & Suffix, Counter, and Case apply live.
 * - Find & Replace and Cleanup commit via explicit Apply buttons.
 */
export const initRenameRulesPanel = (
  containerEl,
  { onChange, onFixDuplicates } = {}
) => {
  if (!containerEl) {
    return {
      getRules: () => ({ ...DEFAULT_RENAME_RULES }),
      resetRules: () => {},
      syncStatus: () => {},
      destroy: () => {},
    };
  }

  containerEl.innerHTML = renameRulesTemplate;

  const ac = new AbortController();
  const { signal } = ac;
  const imeGuard = createImeEnterGuard();

  let rules = { ...DEFAULT_RENAME_RULES };
  let findDraft = pickKeys(DEFAULT_RENAME_RULES, FIND_KEYS);
  let cleanupDraft = pickKeys(DEFAULT_RENAME_RULES, CLEANUP_KEYS);

  const caseButtons = Array.from(
    containerEl.querySelectorAll("[data-rename-case]")
  ).map((el) => ({ el, value: el.dataset.renameCase }));

  const counterButtons = Array.from(
    containerEl.querySelectorAll("[data-rename-counter]")
  ).map((el) => ({ el, value: el.dataset.renameCounter }));

  const flagControls = FLAG_SPECS.map((spec) => ({
    ...spec,
    el: containerEl.querySelector(spec.selector),
  }));
  const cleanupControls = CLEANUP_SPECS.map((spec) => ({
    ...spec,
    el: containerEl.querySelector(spec.selector),
  }));

  const inputFind = containerEl.querySelector("#renameInputFind");
  const inputReplace = containerEl.querySelector("#renameInputReplace");
  const regexErrorEl = containerEl.querySelector("#renameRegexError");
  const btnApplyFind = containerEl.querySelector("#btnRenameApplyFind");
  const btnApplyCleanup = containerEl.querySelector("#btnRenameApplyCleanup");

  const inputPrefix = containerEl.querySelector("#renameInputPrefix");
  const inputSuffix = containerEl.querySelector("#renameInputSuffix");

  const counterOptions = containerEl.querySelector("#renameCounterOptions");
  const counterScrubbers = [];

  const fixSection = containerEl.querySelector("#renameFixSection");
  const btnFixDuplicates = containerEl.querySelector("#btnRenameFixDuplicates");

  const syncRegexFeedback = () => {
    const { error } = compileFindPattern(
      findDraft.find,
      findDraft.useRegex,
      findDraft.caseSensitive
    );
    if (regexErrorEl) {
      regexErrorEl.textContent = error ?? "";
      regexErrorEl.classList.toggle("is-hidden", !error);
    }
    inputFind?.classList.toggle("is-invalid", Boolean(error));
    return Boolean(error);
  };

  const syncApplyButtons = () => {
    const hasRegexError = syncRegexFeedback();
    const findDirty = isDifferent(findDraft, rules, FIND_KEYS);
    const cleanupDirty = isDifferent(cleanupDraft, rules, CLEANUP_KEYS);
    setButtonDisabled(btnApplyFind, hasRegexError || !findDirty);
    setButtonDisabled(btnApplyCleanup, !cleanupDirty);
  };

  const syncControlsFromState = () => {
    syncSegmentedButtons(caseButtons, rules.caseMode, "aria-checked");
    syncSegmentedButtons(counterButtons, rules.counterMode, "aria-checked");

    for (const { el, key } of flagControls) {
      if (el) {
        el.classList.toggle("is-active", findDraft[key]);
        el.setAttribute("aria-pressed", String(findDraft[key]));
      }
    }

    if (inputFind && inputFind.value !== findDraft.find) {
      inputFind.value = findDraft.find;
    }
    if (inputReplace && inputReplace.value !== findDraft.replace) {
      inputReplace.value = findDraft.replace;
    }

    for (const { el, key } of cleanupControls) {
      if (el) {
        el.checked = cleanupDraft[key];
      }
    }

    if (inputPrefix && inputPrefix.value !== rules.prefix) {
      inputPrefix.value = rules.prefix;
    }
    if (inputSuffix && inputSuffix.value !== rules.suffix) {
      inputSuffix.value = rules.suffix;
    }
    for (const scrubber of counterScrubbers) {
      scrubber.sync();
    }
    counterOptions?.classList.toggle("is-hidden", rules.counterMode === "none");
    syncApplyButtons();
  };

  const emitChange = (partial) => {
    rules = { ...rules, ...partial };
    syncControlsFromState();
    onChange?.({ ...rules });
  };

  const updateFindDraft = (partial) => {
    findDraft = { ...findDraft, ...partial };
    syncControlsFromState();
  };

  const updateCleanupDraft = (partial) => {
    cleanupDraft = { ...cleanupDraft, ...partial };
    syncControlsFromState();
  };

  const commitFindDraft = () => {
    if (btnApplyFind?.disabled || !isDifferent(findDraft, rules, FIND_KEYS)) {
      return;
    }
    emitChange(findDraft);
  };

  const commitCleanupDraft = () => {
    if (!isDifferent(cleanupDraft, rules, CLEANUP_KEYS)) {
      return;
    }
    emitChange(cleanupDraft);
  };

  const bindFlagControl = ({ el, key }) => {
    el?.addEventListener(
      "click",
      () => updateFindDraft({ [key]: !findDraft[key] }),
      { signal }
    );
  };

  const bindCleanupControl = ({ el, key }) => {
    el?.addEventListener(
      "change",
      (event) => updateCleanupDraft({ [key]: event.target.checked }),
      { signal }
    );
  };

  const bindCounterScrubber = ({ key, min, max }) => {
    const el = containerEl.querySelector(`[data-rename-scrubber="${key}"]`);
    if (!el) {
      return;
    }
    counterScrubbers.push(
      bindPrecisionScrubber(el, {
        getValue: () => rules[key],
        getBounds: () => ({ min, max, step: 1, decimals: 0 }),
        onChange: (nextVal) => {
          const clamped = Math.max(min, Math.min(max, Math.round(nextVal)));
          if (clamped !== rules[key]) {
            emitChange({ [key]: clamped });
          }
        },
      })
    );
  };

  for (const { el, value } of caseButtons) {
    el?.addEventListener("click", () => emitChange({ caseMode: value }), {
      signal,
    });
  }

  for (const { el, value } of counterButtons) {
    el?.addEventListener("click", () => emitChange({ counterMode: value }), {
      signal,
    });
  }

  for (const spec of flagControls) {
    bindFlagControl(spec);
  }
  for (const spec of cleanupControls) {
    bindCleanupControl(spec);
  }
  for (const spec of COUNTER_SPECS) {
    bindCounterScrubber(spec);
  }

  inputFind?.addEventListener(
    "input",
    (event) => updateFindDraft({ find: event.target.value }),
    { signal }
  );
  inputReplace?.addEventListener(
    "input",
    (event) => updateFindDraft({ replace: event.target.value }),
    { signal }
  );

  for (const el of [inputFind, inputReplace]) {
    el?.addEventListener(
      "keydown",
      (event) => {
        if (imeGuard.isEnterSubmit(event)) {
          event.preventDefault();
          commitFindDraft();
        }
      },
      { signal }
    );
  }

  btnApplyFind?.addEventListener("click", commitFindDraft, { signal });
  btnApplyCleanup?.addEventListener("click", commitCleanupDraft, { signal });

  inputPrefix?.addEventListener(
    "input",
    (event) => emitChange({ prefix: event.target.value }),
    { signal }
  );
  inputSuffix?.addEventListener(
    "input",
    (event) => emitChange({ suffix: event.target.value }),
    { signal }
  );

  btnFixDuplicates?.addEventListener("click", () => onFixDuplicates?.(), {
    signal,
  });

  const resetRules = () => {
    rules = { ...DEFAULT_RENAME_RULES };
    findDraft = pickKeys(DEFAULT_RENAME_RULES, FIND_KEYS);
    cleanupDraft = pickKeys(DEFAULT_RENAME_RULES, CLEANUP_KEYS);
    syncControlsFromState();
  };

  const syncStatus = ({ duplicateCount = 0 } = {}) => {
    fixSection?.classList.toggle("is-hidden", duplicateCount === 0);
  };

  syncControlsFromState();

  const destroy = () => {
    for (const scrubber of counterScrubbers) {
      scrubber.destroy();
    }
    ac.abort();
  };

  return {
    getRules: () => ({ ...rules }),
    resetRules,
    syncStatus,
    destroy,
  };
};
