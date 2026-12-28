import {
  createBatchZipPackage,
  FORMAT_META,
  generateDeveloperCode,
  getSingleDownloadSpec,
} from "../../../features/production-export/index.js";
import {
  copyToClipboard,
  triggerBlobDownload,
} from "../../../shared/lib/index.js";
import { syncSegmentedButtons } from "../../../shared/ui/index.js";

/**
 * Decomposed Export section controller for the Assets sidebar widget.
 */
export const initExportSection = (rootEl, { getState, showToast }) => {
  const ac = new AbortController();
  const { signal } = ac;

  const expTargetButtons = [
    { el: rootEl.querySelector("#expTargetGuides"), value: "guides" },
    { el: rootEl.querySelector("#expTargetClean"), value: "clean" },
    { el: rootEl.querySelector("#expTargetComposite"), value: "composite" },
  ];
  const expFormatButtons = [
    { el: rootEl.querySelector("#expFmtFigma"), value: "figma" },
    { el: rootEl.querySelector("#expFmtReact"), value: "react" },
    { el: rootEl.querySelector("#expFmtAndroid"), value: "androidXml" },
  ];

  const exportTargetRow = rootEl.querySelector("#exportTargetRow");
  const btnCopyDevCode = rootEl.querySelector("#btnCopyDevCode");
  const btnCopyDevCodeLabel = rootEl.querySelector("#btnCopyDevCodeLabel");
  const btnDownloadSingle = rootEl.querySelector("#btnDownloadSingle");
  const btnDownloadSingleLabel = rootEl.querySelector(
    "#btnDownloadSingleLabel"
  );
  const iconDownloadFile = rootEl.querySelector("#iconDownloadFile");
  const iconDownloadZip = rootEl.querySelector("#iconDownloadZip");

  const sync = () => {
    const state = getState();
    const hasItems = state.batchQueue.length > 0;
    if (!hasItems && state.exportCodeFormat !== "figma") {
      state.exportCodeFormat = "figma";
    }
    const isSvg = state.exportCodeFormat === "figma";
    const meta = FORMAT_META[state.exportCodeFormat] || FORMAT_META.figma;

    for (const { el, value } of expFormatButtons) {
      if (!el || value === "figma") {
        continue;
      }
      el.disabled = !hasItems;
      let tooltip = "Import an SVG to export Android XML";
      if (hasItems) {
        tooltip =
          value === "react" ? "React JSX Component" : "Android Vector XML";
      } else if (value === "react") {
        tooltip = "Import an SVG to export React JSX";
      }
      el.setAttribute("data-tooltip", tooltip);
    }

    exportTargetRow?.classList.toggle("is-hidden", !(hasItems && isSvg));
    syncSegmentedButtons(
      expFormatButtons,
      state.exportCodeFormat,
      "aria-checked"
    );
    syncSegmentedButtons(expTargetButtons, state.exportTarget, "aria-checked");

    if (btnCopyDevCodeLabel) {
      btnCopyDevCodeLabel.textContent =
        !hasItems && isSvg ? "Copy Grid SVG" : meta.copyLabel || "Copy Code";
    }

    const selectedCount = state.selectedCompareIndices.size;
    const isZipMode = selectedCount >= 2;
    iconDownloadFile?.classList.toggle("is-hidden", isZipMode);
    iconDownloadZip?.classList.toggle("is-hidden", !isZipMode);

    if (btnDownloadSingleLabel) {
      btnDownloadSingleLabel.textContent = isZipMode
        ? `Download ZIP (${selectedCount})`
        : `Download .${meta.ext}`;
    }

    if (!btnDownloadSingle) {
      return;
    }

    if (isZipMode) {
      const tip =
        state.exportCodeFormat === "androidXml"
          ? `Export ${selectedCount} selected Android XML files as ZIP`
          : `Export ${selectedCount} selected .${meta.ext} files + index.ts as ZIP`;
      btnDownloadSingle.setAttribute("data-tooltip", tip);
    } else if (state.batchQueue.length >= 2) {
      btnDownloadSingle.setAttribute(
        "data-tooltip",
        `Download active .${meta.ext} (select 2+ checkboxes for ZIP)`
      );
    } else {
      btnDownloadSingle.removeAttribute("data-tooltip");
    }
  };

  for (const { el, value } of expFormatButtons) {
    el?.addEventListener(
      "click",
      () => {
        getState().exportCodeFormat = value;
        sync();
      },
      { signal }
    );
  }

  for (const { el, value } of expTargetButtons) {
    el?.addEventListener(
      "click",
      () => {
        getState().exportTarget = value;
        sync();
      },
      { signal }
    );
  }

  btnCopyDevCode?.addEventListener(
    "click",
    async () => {
      const state = getState();
      const code = generateDeveloperCode(state, state.exportCodeFormat);
      const label = FORMAT_META[state.exportCodeFormat]?.toastLabel || "Code";
      const ok = await copyToClipboard(code);
      showToast(ok ? `${label} copied` : "Failed to copy to clipboard");
    },
    { signal }
  );

  btnDownloadSingle?.addEventListener(
    "click",
    () => {
      const state = getState();
      if (state.selectedCompareIndices.size >= 2) {
        const { archiveName, blob, count } = createBatchZipPackage(state);
        triggerBlobDownload(blob, archiveName);
        showToast(`Exported ZIP (${count} selected)`);
        return;
      }
      const { filename, mime, content } = getSingleDownloadSpec(
        state,
        state.exportCodeFormat
      );
      const blob = new Blob([content], { type: mime });
      triggerBlobDownload(blob, filename);
      showToast(`Downloaded ${filename}`);
    },
    { signal }
  );

  return {
    sync,
    destroy: () => ac.abort(),
  };
};
