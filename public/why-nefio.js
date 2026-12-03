const journey = document.querySelector('[data-journey]');
const tablist = journey.querySelector('[data-journey-tabs]');
const tabs = Array.from(tablist.querySelectorAll('button'));
const panels = tabs.map((tab) => document.getElementById(tab.getAttribute('aria-controls')));

function selectTab(selectedIndex, { focus = false, animate = false } = {}) {
  tabs.forEach((tab, index) => {
    const selected = index === selectedIndex;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
    panels[index].hidden = !selected;
    panels[index].classList.toggle('why-panel-enter', selected && animate);
  });
  if (focus) tabs[selectedIndex].focus();
}

function selectFromHash() {
  const index = panels.findIndex((panel) => '#' + panel.id === location.hash);
  if (index >= 0) selectTab(index);
  return index >= 0;
}

tablist.setAttribute('role', 'tablist');
tablist.setAttribute('aria-label', 'Действие гостя');
tabs.forEach((tab, index) => {
  tab.setAttribute('role', 'tab');
  panels[index].setAttribute('role', 'tabpanel');
  panels[index].setAttribute('aria-labelledby', tab.id);
  panels[index].tabIndex = 0;
});
if (!selectFromHash()) selectTab(0);
tablist.hidden = false;
window.addEventListener('hashchange', () => {
  if (selectFromHash()) document.getElementById(location.hash.slice(1)).scrollIntoView();
});

tablist.addEventListener('click', (event) => {
  const index = tabs.indexOf(event.target);
  if (index >= 0) selectTab(index, { animate: true });
});

tablist.addEventListener('keydown', (event) => {
  const index = tabs.indexOf(event.target);
  if (index < 0) return;
  const last = tabs.length - 1;
  const next = {
    ArrowLeft: index === 0 ? last : index - 1,
    ArrowRight: index === last ? 0 : index + 1,
    Home: 0,
    End: last,
  }[event.key];
  if (typeof next !== 'number') return;
  event.preventDefault();
  selectTab(next, { focus: true, animate: true });
});
