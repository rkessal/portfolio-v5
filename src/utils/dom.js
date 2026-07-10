// Each Scene mounts its own container (instead of overwriting a shared one) so
// outgoing/incoming pages can coexist during a transition. Positioned fixed
// from creation - DomSyncedPlanes read getBoundingClientRect() as soon as
// their textures resolve, before this would otherwise settle into flow.
export function mountPageContainer(namespace, html) {
  const wrapper = document.getElementById('page_content_wrapper');
  const container = document.createElement('main');
  container.className = 'page_content';
  container.dataset.namespace = namespace;
  container.innerHTML = html;
  container.style.cssText = 'position:fixed; top:0; left:0; width:100%; height:100vh; opacity:0;';
  wrapper.appendChild(container);
  return container;
}
