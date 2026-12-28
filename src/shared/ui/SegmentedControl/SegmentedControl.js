import { syncActiveToggleButtons } from "../../lib/index.js";

/**
 * Reusable SegmentedControl state synchronizer.
 */
export const syncSegmentedButtons = (
  buttons,
  activeValue,
  attrName = "aria-checked"
) => syncActiveToggleButtons(buttons, activeValue, attrName);
