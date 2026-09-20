// Use Chrome's native action behavior to preserve the user gesture.
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(console.error)
async function configureTab(tabId) {
    if (!Number.isInteger(tabId)) return
    try {
        await chrome.sidePanel.setOptions({
            tabId, path: `runner.html?tabId=${tabId}`, enabled: true,
        })
    } catch (error) { console.error('WAUI side panel setup failed:', error) }
}
chrome.tabs.onActivated.addListener(({ tabId }) => configureTab(tabId))
chrome.tabs.onUpdated.addListener((tabId, change) => {
    if (change.status === 'loading') configureTab(tabId)
})
chrome.tabs.query({}).then(tabs => Promise.all(tabs.map(tab => configureTab(tab.id)))).catch(console.error)
