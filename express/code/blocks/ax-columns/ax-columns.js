// Milo always loads this file for any ax-columns block, so it must stay import-free:
// the marquee (above the fold) and the remaining variants each load only what they need.
export default async function init(block) {
  const path = block.classList.contains('marquee')
    ? './marquee/ax-columns-marquee.js'
    : './ax-columns-base.js';
  const { default: decorate } = await import(path);
  return decorate(block);
}
