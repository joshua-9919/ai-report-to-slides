// One delegated listener, also for controls mounted after first paint.
export const eventAliases = Object.freeze({});
export function installShipsiteFunnel(track, mayReport = () => true) {
  if (window.__shipsiteFunnel) return window.__shipsiteFunnel;
  const tags = el => ({moment:el.dataset.shipsiteMoment || 'page',offer:el.dataset.shipsiteOffer || '',tier:el.dataset.product || '',variant:el.dataset.variant || '',experiment:el.dataset.experiment || ''});
  document.addEventListener('click', e => {
    const el = e.target.closest?.('[data-shipsite-cta][data-shipsite-checkout]');
    if (el && !el.matches(':disabled,[aria-disabled=true]') && mayReport()) track('cta_click',tags(el));
  },true);
  const seen = new WeakSet();
  const observer = new IntersectionObserver(entries => {
    for (const {target,isIntersecting} of entries) if (isIntersecting && mayReport() && !seen.has(target)) {
      seen.add(target);
      observer.unobserve(target);
      track('paywall_shown',{...tags(target.querySelector('[data-shipsite-cta]') || target),where:target.dataset.shipsitePaywall});
    }
  });
  function refresh(){document.querySelectorAll('[data-shipsite-paywall]').forEach(el=>{if(!seen.has(el)) observer.observe(el)});}
  new MutationObserver(refresh).observe(document.body,{childList:true,subtree:true});
  refresh();
  return window.__shipsiteFunnel = {refresh};
}
