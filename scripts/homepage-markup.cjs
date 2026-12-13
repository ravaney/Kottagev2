/** Public homepage fallback. Live inventory is rendered by the application. */
module.exports = ({ renderShell, renderCollectionPromo, escapeHtml, home }) => renderShell({
  activePath: '/',
  footerCopy: `© ${new Date().getFullYear()} Blu Kottage. Jamaica, at your pace.`,
  content: `
    <section class="bk-hero" id="home-top" tabindex="-1">
      <div class="bk-hero-copy">
        <span class="bk-eyebrow">YOUR ISLAND ESCAPE STARTS HERE</span>
        <h1>Book boutique hotels, villas, and premium stays in Jamaica</h1>
        <p class="bk-hero-description">Discover Jamaica’s hidden gems and reserve unforgettable stays across the island, from coastal escapes to mountain retreats.</p>
        <div class="bk-hero-actions"><a class="bk-button" href="/search">Find your perfect stay</a><a class="bk-button-secondary" href="#collection">Discover more below</a></div>
      </div>
      <div class="bk-hero-panel"><img src="/swift river.jpg" alt="Swift River, Jamaica" /><div class="bk-hero-panel-copy"><strong>Jamaica, at your pace.</strong><div>Coastal mornings, mountain air, and a place to call your own.</div></div></div>
    </section>
    <nav class="bk-home-sections" aria-label="Homepage sections">
      <a href="#home-top">Find a stay</a><a href="#collection">Collection</a><a href="#content-section">Popular stays</a><a href="#destinations">Destinations</a><a href="#plan-your-stay">Plan your stay</a>
    </nav>
    ${renderCollectionPromo()}
    <section class="bk-section" id="content-section" tabindex="-1">
      <div class="bk-section-head"><span class="bk-eyebrow">STAYS PEOPLE LOVE</span><h2>Find somewhere you’ll love coming back to.</h2><p>A few places to start your search, from coastal escapes to quieter corners of the island.</p></div>
      <a class="bk-button" href="/search">Explore all stays &rarr;</a>
    </section>
    <section class="bk-section" id="destinations" tabindex="-1">
      <div class="bk-section-head"><span class="bk-eyebrow">A DIFFERENT SIDE OF THE ISLAND</span><h2>Where will Jamaica take you?</h2><p>Coastal mornings, mountain air, or a weekend in the heart of it all.</p></div>
      <div class="bk-grid cols-3">
        ${home.regions.map(region => `<article class="bk-card"><img src="${escapeHtml(region.image)}" alt="${escapeHtml(region.title)}" loading="lazy" /><div class="bk-card-copy"><h3>${escapeHtml(region.title)}</h3><p>${escapeHtml(region.body)}</p><a class="bk-button-secondary" href="/search?location=${encodeURIComponent(region.title)}">Find your stay &rarr;</a></div></article>`).join('')}
      </div>
    </section>
    <section class="bk-section" id="plan-your-stay" tabindex="-1">
      <div class="bk-section-head"><span class="bk-eyebrow">LESS GUESSWORK. MORE GETAWAY.</span><h2>Your next escape, made simple.</h2><p>From that first spark of an idea to a place that feels right.</p></div>
      <div class="bk-grid cols-3">
        <article class="bk-tile"><div class="bk-tile-copy"><span class="bk-eyebrow">01</span><h3>Find your kind of place</h3><p>Start with a destination, your travel dates, and who’s coming along.</p></div></article>
        <article class="bk-tile"><div class="bk-tile-copy"><span class="bk-eyebrow">02</span><h3>Make it your own</h3><p>Compare rooms, amenities, and the little details that matter to your stay.</p></div></article>
        <article class="bk-tile"><div class="bk-tile-copy"><span class="bk-eyebrow">03</span><h3>Let the island do the rest</h3><p>Choose your stay, review your booking, and start looking forward to Jamaica.</p></div></article>
      </div>
      <div class="bk-hero-actions"><a class="bk-button-secondary" href="/nomad-network">Discover Nomad stays &rarr;</a><a class="bk-button-secondary" href="/Events">Explore island events &rarr;</a></div>
      <div class="bk-home-closing"><span class="bk-eyebrow">YOUR NEXT CHAPTER, ISLAND EDITION</span><h2>A little planning. A lot of Jamaica.</h2><p>Find a place to settle in, then make the island your own.</p><a class="bk-button" href="/search">Find my island stay &rarr;</a></div>
    </section>`,
});
