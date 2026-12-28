import { bindScrubberCore } from "../scrubberCore.js";

/**
 * Reusable DimensionScrubber behavior (drag, direct integer input, full keyboard + ARIA support).
 */
export function bindDimensionScrubber(
  scrubberEl,
  { min = 8, max = 1024, getValue, onDragStart, onChange }
) {
  const input = scrubberEl.querySelector(".dim-scrubber__input");
  const clamp = (val) => Math.max(min, Math.min(max, val));

  const { destroy } = bindScrubberCore(scrubberEl, input, {
    onPrepareEditor: (el) => {
      el.value = String(getValue());
    },
    onCommitEditor: (el) => {
      const parsed = Number.parseInt(el.value, 10);
      const next = Number.isFinite(parsed) ? parsed : getValue();
      onChange(clamp(next), null);
    },
    onStepKey: (dir, e) => {
      const step = e.shiftKey ? 8 : 1;
      onChange(clamp(getValue() + dir * step), null);
    },
    onDragStart: () => (onDragStart ? onDragStart() : { value: getValue() }),
    onDragMove: (dx, e, snapshot) => {
      const mult = e.shiftKey ? 4 : e.altKey ? 0.25 : 1;
      const delta = Math.round((dx / 3) * mult);
      onChange(clamp(snapshot.value + delta), snapshot);
    },
  });

  function sync() {
    const val = getValue();
    const valEl = scrubberEl.querySelector(".dim-scrubber__val");
    if (valEl) {
      valEl.textContent = String(val);
    }
    scrubberEl.setAttribute("aria-valuenow", String(val));
    scrubberEl.setAttribute("aria-valuemin", String(min));
    scrubberEl.setAttribute("aria-valuemax", String(max));
  }

  return { sync, destroy };
}
