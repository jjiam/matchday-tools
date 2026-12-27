// Opening a page in another tab, the only place that calls GM_openInTab.

// front: over this tab, for the reader; else behind it. → the tab ({ close(), onclose }), or null when it couldn't be opened.
export function openTab(url, { front }) {
    try {
        return GM_openInTab(url, { active: front, insert: true }) || null;
    } catch (err) {
        console.warn('[FBref Tools] Could not open a tab:', err);
        return null;
    }
}
