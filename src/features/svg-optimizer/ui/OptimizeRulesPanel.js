import { syncSegmentedButtons } from "../../../shared/ui/index.js";
import {
  applyLevelPreset,
  detectActiveLevel,
  OPTION_SECTIONS,
} from "../model/presets.js";
import { optimizeRulesTemplate } from "./optimizeRulesTemplate.js";

export const initOptimizeRulesPanel = (
  containerEl,
  {
    getOptions,
    getSelectionSummary,
    onOptionsChange,
    onOptimizeActive,
    onOptimizeSelected,
    onOptimizeAll,
  } = {}
) => {
  if (!containerEl) {
    return { sync: () => {}, setBusy: () => {}, destroy: () => {} };
  }

  containerEl.innerHTML = optimizeRulesTemplate;
  const ac = new AbortController();
  const { signal } = ac;

  const btnOptimizeActive = containerEl.querySelector("#btnOptimizeActive");
  const presetModifiedEl = containerEl.querySelector("#optPresetModified");

  const levelButtons = Array.from(
    containerEl.querySelectorAll("[data-level]")
  ).map((el) => ({ el, value: el.dataset.level }));

  const precisionButtons = Array.from(
    containerEl.querySelectorAll("[data-precision]")
  ).map((el) => ({ el, value: Number(el.dataset.precision) }));

  const checkboxes = Array.from(
    containerEl.querySelectorAll('input[id^="optRule-"]')
  );

  const sectionEls = Array.from(containerEl.querySelectorAll("[data-section]"));

  const getCtaAction = () => {
    const summary = getSelectionSummary?.() || {
      selectedCount: 0,
      totalCount: 0,
    };
    const { selectedCount, totalCount } = summary;
    if (totalCount > 1 && selectedCount === totalCount) {
      return { label: "Optimize All", run: onOptimizeAll };
    }
    if (selectedCount > 1) {
      return { label: "Optimize Selected", run: onOptimizeSelected };
    }
    return { label: "Optimize", run: onOptimizeActive };
  };

  const syncCtaButton = () => {
    if (!btnOptimizeActive || btnOptimizeActive.disabled) {
      return;
    }
    btnOptimizeActive.textContent = getCtaAction().label;
  };

  const sync = () => {
    const options = getOptions?.() || {};
    const activeLevel = detectActiveLevel(options);

    syncSegmentedButtons(levelButtons, activeLevel);
    syncSegmentedButtons(precisionButtons, options.precision);

    presetModifiedEl?.classList.toggle("is-hidden", Boolean(activeLevel));

    for (const input of checkboxes) {
      const key = input.value;
      input.checked = Boolean(options[key]);
    }

    for (const section of OPTION_SECTIONS) {
      const enabled = section.items.filter((item) =>
        Boolean(options[item.key])
      ).length;
      const badge = containerEl.querySelector(
        `[data-section-count="${section.id}"]`
      );
      if (badge) {
        badge.textContent = `${enabled}/${section.items.length}`;
      }
    }

    syncCtaButton();
  };

  btnOptimizeActive?.addEventListener(
    "click",
    () => {
      getCtaAction().run?.();
    },
    { signal }
  );

  for (const { el, value } of levelButtons) {
    el.addEventListener(
      "click",
      () => {
        onOptionsChange?.(applyLevelPreset(value));
        sync();
      },
      { signal }
    );
  }

  for (const { el, value } of precisionButtons) {
    el.addEventListener(
      "click",
      () => {
        const current = getOptions?.() || {};
        onOptionsChange?.({ ...current, precision: value });
        sync();
      },
      { signal }
    );
  }

  for (const input of checkboxes) {
    input.addEventListener(
      "change",
      () => {
        const key = input.value;
        const current = getOptions?.() || {};
        onOptionsChange?.({ ...current, [key]: input.checked });
        sync();
      },
      { signal }
    );
  }

  for (const secEl of sectionEls) {
    const toggle = secEl.querySelector("[data-section-toggle]");
    toggle?.addEventListener(
      "click",
      () => {
        const collapsed = secEl.classList.toggle("is-collapsed");
        toggle.setAttribute("aria-expanded", collapsed ? "false" : "true");
      },
      { signal }
    );
  }

  sync();

  return {
    sync,
    setBusy: (busy) => {
      if (btnOptimizeActive) {
        btnOptimizeActive.disabled = Boolean(busy);
        btnOptimizeActive.textContent = busy
          ? "Optimizing…"
          : getCtaAction().label;
      }
    },
    destroy: () => ac.abort(),
  };
};
