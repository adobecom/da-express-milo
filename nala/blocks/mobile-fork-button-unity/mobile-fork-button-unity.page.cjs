const { MobileForkBlock } = require('../../libs/mobile-fork.cjs');

class MobileForkButtonUnityBlock extends MobileForkBlock {
  constructor(page, selector = 'main .floating-button-wrapper') {
    super(page, selector, 'unity-upload');
  }
}

module.exports = MobileForkButtonUnityBlock;
