export function createLevelTabs({ levels, selected, onChange, ariaLabel }) {
  const tablist = document.createElement('div');
  tablist.className = 'level-tabs';
  tablist.setAttribute('role', 'tablist');
  tablist.setAttribute('aria-label', ariaLabel);

  const ids = levels.map(level => level.id);
  const tabs = new Map();
  let current = null;

  function select(id, { focus = false } = {}) {
    if (!tabs.has(id) || id === current) return;
    current = id;
    tabs.forEach((tab, tabId) => {
      const isSelected = tabId === id;
      tab.setAttribute('aria-selected', String(isSelected));
      tab.tabIndex = isSelected ? 0 : -1;
    });
    if (focus) tabs.get(id).focus();
    onChange(id);
  }

  function moveBy(offset) {
    const next = ids[(ids.indexOf(current) + offset + ids.length) % ids.length];
    select(next, { focus: true });
  }

  levels.forEach(({ id, label }) => {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.className = 'level-tab';
    tab.id = `records-tab-${id}`;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-selected', 'false');
    tab.setAttribute('aria-controls', 'records-panel');
    tab.tabIndex = -1;
    tab.textContent = label;

    tab.addEventListener('click', () => select(id));
    tab.addEventListener('keydown', event => {
      if (event.key === 'ArrowRight') {
        moveBy(1);
        event.preventDefault();
      } else if (event.key === 'ArrowLeft') {
        moveBy(-1);
        event.preventDefault();
      } else if (event.key === 'Home') {
        select(ids[0], { focus: true });
        event.preventDefault();
      } else if (event.key === 'End') {
        select(ids[ids.length - 1], { focus: true });
        event.preventDefault();
      }
    });

    tabs.set(id, tab);
    tablist.appendChild(tab);
  });

  select(selected);

  return {
    element: tablist,
    select,
    get selected() {
      return current;
    }
  };
}
