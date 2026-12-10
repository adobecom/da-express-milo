// Simulate the external SDK store; rendering, controls and accordion updates stay real.
function createZazzlePDPStore(env) {
  const listeners = new Set();
  const image = {
    id: 'front',
    type: 'image',
    title: 'Business card front',
    url: new URL('./product.svg', new URL('/nala/blocks/print-product-detail/fixtures/', window.location.origin)).href,
  };
  let state = null;
  const notify = () => listeners.forEach((listener) => listener());
  return {
    env,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => state,
    async fetchProduct() {
      state = {
        title: 'Test business cards',
        productType: 'zazzle_businesscard',
        attributes: [{
          name: 'style',
          title: 'Paper',
          selectedOptionValue: 'standard',
          selectedOptionTitle: 'Standard',
          selector: {
            type: 'radio',
            options: [
              { value: 'standard', title: 'Standard' },
              { value: 'premium', title: 'Premium' },
            ],
          },
        }],
        descriptionComponents: [
          { attributeTitle: 'Size', descriptionHTML: '<p>Standard landscape business cards.</p>' },
          { attributeTitle: 'Paper', descriptionHTML: '<p>Standard paper with a smooth finish.</p>' },
          { attributeTitle: 'Printing', descriptionHTML: '<p>Full-color double-sided printing.</p>' },
        ],
        pricing: { totalPrice: '$20.00', originalTotalPrice: '$20.00', unitPrice: '$0.20' },
        quantity: 100,
        quantityOptions: [{ quantity: 100, label: '100 cards' }, { quantity: 200, label: '200 cards' }],
        realviews: [image],
        selectedRealview: image,
        expressProductSettings: 'nala-business-card',
      };
      notify();
    },
    selectOption(name, value) {
      const premium = value === 'premium';
      state = {
        ...state,
        attributes: state.attributes.map((attribute) => (attribute.name === name ? {
          ...attribute,
          selectedOptionValue: value,
          selectedOptionTitle: premium ? 'Premium' : 'Standard',
        } : attribute)),
        pricing: { ...state.pricing, totalPrice: premium ? '$25.00' : '$20.00' },
        descriptionComponents: state.descriptionComponents.map((description) => (
          description.attributeTitle === 'Paper'
            ? { ...description, descriptionHTML: `<p>${premium ? 'Premium' : 'Standard'} paper with a smooth finish.</p>` }
            : description
        )),
      };
      notify();
    },
    selectQuantity(quantity) {
      state = { ...state, quantity };
      notify();
    },
  };
}

module.exports = createZazzlePDPStore;
