// One extension worker serves all tabs. Only a debounced query opens the model files.
importScripts('navigation.js', 'semantic.js');

let model;
async function load() {
  const response = await fetch(chrome.runtime.getURL('model/potion.bin'));
  if (!response.ok) throw Error('Navigation model unavailable');
  return semanticIndex(await response.arrayBuffer(), Navigation.descriptions);
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.type !== 'page-search' || sender.id !== chrome.runtime.id) return;
  model ??= load().catch(() => { model = null; return null; });
  model.then(rank => respond(rank ? rank(message.query, message.names) : []));
  return true;
});
