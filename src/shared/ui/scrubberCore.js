/**
 * Shared scrubber interaction engine for DimensionScrubber and PrecisionScrubber:
 * pointer drag with Shift/Alt multipliers, click-to-edit inline input, and keyboard arrows/Enter/Escape.
 */
export const bindScrubberCore = (
  scrubberEl,
  input,
  {
    ignoreTarget,
    onPrepareEditor,
    onCommitEditor,
    onStepKey,
    onDragStart,
    onDragMove,
    onCleanup,
  }
) => {
  const ac = new AbortController();
  const { signal } = ac;

  let isDragging = false;
  let startX = 0;
  let startSnapshot = null;
  let didMove = false;

  const openEditor = () => {
    if (!input) {
      return;
    }
    onPrepareEditor?.(input);
    input.classList.remove("is-hidden");
    input.focus();
    input.select();
  };

  const commitEditor = () => {
    if (!input || input.classList.contains("is-hidden")) {
      return;
    }
    input.classList.add("is-hidden");
    onCommitEditor?.(input);
  };

  scrubberEl.addEventListener(
    "keydown",
    (e) => {
      if (e.target === input) {
        return;
      }
      if (e.key === "ArrowRight" || e.key === "ArrowUp") {
        e.preventDefault();
        onStepKey?.(1, e);
      } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
        e.preventDefault();
        onStepKey?.(-1, e);
      } else if (e.key === "Enter") {
        e.preventDefault();
        openEditor();
      }
    },
    { signal }
  );

  scrubberEl.addEventListener(
    "pointerdown",
    (e) => {
      if (e.target === input || ignoreTarget?.(e.target)) {
        return;
      }
      isDragging = true;
      didMove = false;
      startX = e.clientX;
      startSnapshot = onDragStart?.() ?? null;
      try {
        scrubberEl.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failures on synthetic events
      }
    },
    { signal }
  );

  scrubberEl.addEventListener(
    "pointermove",
    (e) => {
      if (!isDragging) {
        return;
      }
      const dx = e.clientX - startX;
      if (!didMove && Math.abs(dx) > 2) {
        didMove = true;
      }
      if (!didMove) {
        return;
      }
      onDragMove?.(dx, e, startSnapshot);
    },
    { signal }
  );

  const endDrag = (e) => {
    if (!isDragging) {
      return;
    }
    isDragging = false;
    try {
      scrubberEl.releasePointerCapture(e.pointerId);
    } catch {
      // Capture may already be released
    }
    if (!didMove && e.type === "pointerup") {
      openEditor();
    }
  };

  scrubberEl.addEventListener("pointerup", endDrag, { signal });
  scrubberEl.addEventListener("pointercancel", endDrag, { signal });

  if (input) {
    input.addEventListener(
      "keydown",
      (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          commitEditor();
        } else if (e.key === "Escape") {
          e.preventDefault();
          input.classList.add("is-hidden");
          scrubberEl.focus();
        }
      },
      { signal }
    );
    input.addEventListener("blur", commitEditor, { signal });
  }

  return {
    signal,
    destroy: () => {
      onCleanup?.();
      ac.abort();
    },
  };
};
