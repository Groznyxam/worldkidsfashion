const wkfCatalog = {
  url: 'https://szzgsablhmzvbicfhvkb.supabase.co',
  key: 'sb_publishable_rCbZMyWXL20Yx-hlsC6v3w_f4tjgNPJ',

  async load() {
    const params = new URLSearchParams({
      select: 'id,sku,category,subcategory,name,description,sizes,age_range,moq,image_url,is_organic,display_price_range',
      available: 'eq.true',
      order: 'category,sku'
    });
    const response = await fetch(`${this.url}/rest/v1/products?${params}`, {
      headers: { apikey: this.key }
    });
    if (!response.ok) throw new Error('Could not load catalog');
    return response.json();
  },

  matches(product, query) {
    const search = query.trim().toLowerCase();
    return [product.name, product.sku, product.subcategory].some(
      value => value?.toLowerCase().includes(search)
    );
  },

  productLink(product) {
    return `catalog.html?sku=${encodeURIComponent(product.sku)}`;
  }
};
