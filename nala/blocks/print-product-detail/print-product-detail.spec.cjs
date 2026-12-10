module.exports = {
  name: 'Express Print Product Detail Block',
  features: [
    {
      tcid: '0',
      name: '@print-product-detail block loads and displays content',
      path: '/nala/blocks/print-product-detail/fixtures/product.html',
      tags: '@express @print-product-detail @smoke',
    },
    {
      tcid: '1',
      name: '@print-product-detail interactive elements work',
      path: '/nala/blocks/print-product-detail/fixtures/product.html',
      tags: '@express @print-product-detail @regression',
    },
    {
      tcid: '2',
      name: '@print-product-detail accessibility compliance',
      path: '/nala/blocks/print-product-detail/fixtures/product.html',
      tags: '@express @print-product-detail @accessibility',
    },
  ],
};
