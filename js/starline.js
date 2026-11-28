(function () {
  'use strict';
  // Announce filter selection and keep the feature layout only in the complete list.
  document.querySelectorAll('.filter-btn').forEach(function (filter) {
    filter.setAttribute('aria-pressed', String(filter.classList.contains('active')));
    filter.addEventListener('click', function () {
      document.querySelectorAll('.filter-btn').forEach(function (other) { other.setAttribute('aria-pressed', String(other === filter)); });
      const featured = document.querySelector('.post-card:first-child');
      if (featured) featured.classList.toggle('featured-post', filter.dataset.tag === 'all');
    });
  });
  const burger = document.querySelector('.burger');
  const links = document.querySelector('.nav-links');
  if (burger && links) {
    burger.setAttribute('aria-expanded', String(links.classList.contains('open')));
    new MutationObserver(function () { burger.setAttribute('aria-expanded', String(links.classList.contains('open'))); }).observe(links, {attributes:true,attributeFilter:['class']});
  }
})();
