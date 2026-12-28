import { bindScrubberCore } from "../scrubberCore.js";

/**
 * Reusable PrecisionScrubber behavior (drag, step +/-, direct numeric input, keyboard arrows/Enter).
 */
export function bindPrecisionScrubber(
  scrubberEl,
  { getValue, getBounds, onChange }
) {
  const input = scrubberEl.querySelector(".scrubber-input");

  const { signal, destroy } = bindScrubberCore(scrubberEl, input, {
    ignoreTarget: (target) => Boolean(target.closest?.(".scrubber-step-btn")),
    onPrepareEditor: (el) => {
      const bounds = getBounds();
      el.step = String(bounds.step);
      el.min = String(bounds.min);
      el.max = String(bounds.max);
      el.value = String(getValue());
    },
    onCommitEditor: (el) => {
      const parsed = Number.parseFloat(el.value);
      if (Number.isFinite(parsed)) {
        onChange(parsed);
      }
    },
    onStepKey: (dir, e) => {
      const bounds = getBounds();
      const step = bounds.step * (e.shiftKey ? 4 : 1);
      onChange(getValue() + dir * step);
    },
    onDragStart: () => getValue(),
    onDragMove: (dx, e, startVal) => {
      const bounds = getBounds();
      const mult = e.shiftKey ? 4 : e.altKey ? 0.2 : 1;
      onChange(startVal + dx * (bounds.step / 5) * mult);
    },
  });

  for (const btn of scrubberEl.querySelectorAll(".scrubber-step-btn")) {
    btn.addEventListener(
      "click",
      (e) => {
        e.stopPropagation();
        const bounds = getBounds();
        const delta = btn.dataset.action === "inc" ? bounds.step : -bounds.step;
        onChange(getValue() + delta);
      },
      { signal }
    );
  }

  function sync() {
    const val = getValue();
    const bounds = getBounds();
    const valSpan = scrubberEl.querySelector(".scrubber-val");
    const bar = scrubberEl.querySelector(".scrubber-bar");
    if (valSpan) {
      valSpan.textContent = val.toFixed(bounds.decimals);
    }
    if (scrubberEl.getAttribute("role") === "slider") {
      scrubberEl.setAttribute("aria-valuenow", String(val));
      scrubberEl.setAttribute("aria-valuemin", String(bounds.min));
      scrubberEl.setAttribute("aria-valuemax", String(bounds.max));
    } else if (input) {
      input.value = String(val);
      input.min = String(bounds.min);
      input.max = String(bounds.max);
    }
    if (bar) {
      const range = bounds.max - bounds.min;
      const pct =
        range <= 0
          ? 0
          : Math.max(0, Math.min(100, ((val - bounds.min) / range) * 100));
      bar.style.setProperty("--scrubber-pct", `${pct}%`);
    }
  }

  return { sync, destroy };
}
