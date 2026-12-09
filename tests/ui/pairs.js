export async function cardIdentities(page) {
  return page.locator('.memory-card .front-face').evaluateAll(images =>
    images.map(image => image.getAttribute('src').split('/').pop().replace(/\.jpeg$/, ''))
  );
}

export async function pairGroups(page) {
  const groups = new Map();
  (await cardIdentities(page)).forEach((id, index) => {
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(index);
  });
  return [...groups.values()];
}
