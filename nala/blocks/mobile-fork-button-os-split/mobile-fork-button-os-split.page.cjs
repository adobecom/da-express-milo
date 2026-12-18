const { MobileForkBlock } = require('../../libs/mobile-fork.cjs');

class MobileForkButtonOsSplitBlock extends MobileForkBlock {
  constructor(page, selector = 'main .floating-button-wrapper') {
    super(page, selector, 'mobile-fqa-upload');
  }
}

module.exports = MobileForkButtonOsSplitBlock;
