const tabList = document.querySelector('.scenario-tabs');
const tabs = Array.from(tabList.querySelectorAll('button'));

function selectTab(activeTab) {
  for (const tab of tabs) {
    const selected = tab === activeTab;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
    document.getElementById(tab.getAttribute('aria-controls')).hidden = !selected;
  }
}

tabList.setAttribute('role', 'tablist');

for (const tab of tabs) {
  tab.setAttribute('role', 'tab');
  tab.addEventListener('click', () => selectTab(tab));

  const panel = document.getElementById(tab.getAttribute('aria-controls'));
  panel.setAttribute('role', 'tabpanel');
  panel.setAttribute('aria-labelledby', tab.id);
  panel.tabIndex = 0;
}

tabList.addEventListener('keydown', (event) => {
  const index = tabs.indexOf(event.target);
  const navigation = {
    ArrowLeft: (index - 1 + tabs.length) % tabs.length,
    ArrowRight: (index + 1) % tabs.length,
    Home: 0,
    End: tabs.length - 1,
  };

  if (!Object.hasOwn(navigation, event.key)) return;

  event.preventDefault();
  const nextTab = tabs[navigation[event.key]];
  selectTab(nextTab);
  nextTab.focus();
});

selectTab(tabs[0]);
tabList.hidden = false;
