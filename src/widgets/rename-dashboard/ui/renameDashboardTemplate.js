import { renderIcon } from "../../../shared/ui/index.js";

export const renameDashboardTemplate = `
  <section
    aria-label="Batch Rename Workspace"
    class="workspace-pane rename-area app-scroll is-hidden"
    id="renameArea"
  >
    <div class="matrix-empty-prompt is-hidden" id="renameEmptyBanner">
      <button class="ui-btn ui-btn--lg" id="btnRenameLoadSamples" type="button">
        Try demo icons
      </button>
    </div>

    <div class="rename-container" id="renameContainer">
      <header class="ui-row-between rename-toolbar">
        <div class="ui-row-cluster">
          <span class="rename-toolbar__summary tnum" id="renameSelectionSummary">
            0 / 0 selected
          </span>
          <div aria-label="Batch selection" class="ui-chip-group" role="group">
            <button class="ui-interactive-tonal ui-chip" id="btnRenameSelectAll" type="button">
              All
            </button>
            <button class="ui-interactive-tonal ui-chip" id="btnRenameSelectNone" type="button">
              None
            </button>
          </div>
          <span
            class="ui-tag rename-conflict-tag is-hidden"
            id="renameConflictTag"
            role="status"
          ></span>
        </div>

        <div aria-label="Table actions" class="ui-chip-group" role="group">
          <button
            class="ui-interactive-tonal ui-chip is-hidden"
            data-tooltip="Restore initial order"
            id="btnRenameSortReset"
            type="button"
          >
            Initial Order
          </button>
          <div class="rename-sort-dropdown" id="renameSortDropdown"></div>
          <button
            aria-label="Reset rules and names"
            class="ui-danger-icon-btn"
            data-tooltip="Reset rules & names"
            id="btnRenameReset"
            type="button"
          >
            ${renderIcon("resetAction")}
          </button>
        </div>
      </header>

      <div class="rename-table-wrap">
        <table class="rename-table" aria-label="Batch rename preview">
          <colgroup>
            <col class="rename-col-drag">
            <col class="rename-col-check">
            <col class="rename-col-num">
            <col class="rename-col-preview">
            <col class="rename-col-orig">
            <col class="rename-col-arrow">
            <col class="rename-col-next">
            <col class="rename-col-action">
          </colgroup>
          <thead>
            <tr>
              <th scope="col" aria-label="Reorder"></th>
              <th scope="col" class="rename-th-center">
                <input
                  aria-label="Toggle all icons"
                  class="ui-checkbox__input"
                  id="renameHeaderToggleAll"
                  type="checkbox"
                >
              </th>
              <th scope="col">#</th>
              <th scope="col">Icon</th>
              <th scope="col">Original</th>
              <th scope="col" aria-label="Renamed to"></th>
              <th scope="col">New Name</th>
              <th scope="col" class="rename-th-end">Status</th>
            </tr>
          </thead>
          <tbody id="renameTableBody" class="rename-tbody"></tbody>
        </table>
      </div>
      <div
        aria-live="polite"
        class="sr-only"
        id="renameLiveRegion"
        role="status"
      ></div>
    </div>
  </section>
`;
