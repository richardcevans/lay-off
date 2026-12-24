// Runs only when you click the button or press the shortcut.
// Injects layoff.js into the current tab, then shows how many overlays it removed.

chrome.action.onClicked.addListener(async (tab) => {
  let label = "n/a"; // pages Chrome does not let extensions touch, such as chrome://
  try {
    const [run] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["layoff.js"],
    });
    label = String(run.result);
  } catch (error) {
    console.warn("Lay Off! cannot run on this page:", error.message);
  }
  try {
    await chrome.action.setBadgeText({ tabId: tab.id, text: label });
  } catch {
    // The tab was closed in the meantime.
  }
});
