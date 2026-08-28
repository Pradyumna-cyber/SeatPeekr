chrome.action.onClicked.addListener((tab) => {
  if (tab.id) chrome.tabs.sendMessage(tab.id, { type: 'SEAT_VIEW_OPEN' }).catch(() => undefined);
});
