/* eslint-env mocha */

import { expect } from '@esm-bundle/chai';
import sinon from 'sinon';
import ColorThemeExpressController from '../../../express/code/scripts/color-shared/controllers/ColorThemeExpressController.js';

const {
  createSwatchRailControllerBridge,
  buildPrimaryColorContent,
  makeTransformPalette,
} = await import('../../../express/code/blocks/color-wheel/color-wheel.js');

const PALETTE = ['#B72818', '#185DB8', '#99B818', '#63332E', '#232C38'];

const hexes = (state) => state.swatches.map((s) => s.hex);

function createController(overrides = {}) {
  return new ColorThemeExpressController({
    swatches: PALETTE,
    harmonyRule: 'CUSTOM',
    baseColorIndex: 0,
    ...overrides,
  });
}

function createFakeBaseColorAdapter() {
  const calls = [];
  const factory = (hex, mode, options) => {
    const element = document.createElement('div');
    element.className = 'fake-base-color';
    // eslint-disable-next-line no-underscore-dangle
    element._setLocked = sinon.spy();
    const adapter = { element, destroy: sinon.spy() };
    calls.push({ hex, mode, options, adapter });
    return adapter;
  };
  return { factory, calls, last: () => calls[calls.length - 1] };
}

describe('color-wheel lock functionality (swatch rail bridge)', () => {
  let controller;
  let bridge;

  beforeEach(() => {
    controller = createController({ harmonyRule: 'ANALOGOUS' });
    bridge = createSwatchRailControllerBridge(controller);
  });

  afterEach(() => {
    bridge.destroy();
    controller.destroy();
  });

  it('starts with no locked colors', () => {
    expect([...bridge.getState().lockedByIndex]).to.deep.equal([]);
  });

  it('returns a copy of the locked set so callers cannot mutate lock state', () => {
    bridge.setState({ lockedByIndex: new Set([1]) });
    bridge.getState().lockedByIndex.add(4);
    expect([...bridge.getState().lockedByIndex]).to.deep.equal([1]);
  });

  it('switches an active harmony to CUSTOM when a color is locked', () => {
    bridge.setState({ lockedByIndex: new Set([2]) });
    expect(bridge.getState().harmonyRule).to.equal('CUSTOM');
    expect([...bridge.getState().lockedByIndex]).to.deep.equal([2]);
  });

  it('does not change the harmony rule when a color is unlocked', () => {
    bridge.setState({ lockedByIndex: new Set([1, 2]) });
    controller.setHarmonyRule('TRIAD');
    bridge.setState({ lockedByIndex: new Set([1]) });
    expect(bridge.getState().harmonyRule).to.equal('TRIAD');
  });

  it('does not call setHarmonyRule when locking while already CUSTOM', () => {
    controller.setHarmonyRule('CUSTOM');
    const spy = sinon.spy(controller, 'setHarmonyRule');
    bridge.setState({ lockedByIndex: new Set([0]) });
    expect(spy.called).to.be.false;
  });

  it('accepts arrays and drops invalid indices', () => {
    bridge.setState({ lockedByIndex: [0, -1, 1.5, '2', 3] });
    expect([...bridge.getState().lockedByIndex]).to.deep.equal([0, 3]);
  });

  it('clears locks when given a non-collection value', () => {
    bridge.setState({ lockedByIndex: new Set([1, 2]) });
    bridge.setState({ lockedByIndex: null });
    expect(bridge.getState().lockedByIndex.size).to.equal(0);
  });

  it('notifies subscribers with the updated locks until they unsubscribe', () => {
    const received = [];
    const unsubscribe = bridge.subscribe((state) => received.push([...state.lockedByIndex]));
    expect(received).to.deep.equal([[]]);

    bridge.setState({ lockedByIndex: new Set([3]) });
    expect(received[received.length - 1]).to.deep.equal([3]);

    unsubscribe();
    const countAfterUnsubscribe = received.length;
    bridge.setState({ lockedByIndex: new Set() });
    expect(received.length).to.equal(countAfterUnsubscribe);
  });

  it('keeps locked colors when the palette is regenerated', () => {
    bridge.setState({ lockedByIndex: new Set([1, 3]) });
    const current = hexes(controller.getState());
    const transform = makeTransformPalette(
      () => controller.getState().harmonyRule,
      () => bridge,
      () => controller.getState(),
    );
    const regenerated = transform(['#000001', '#000002', '#000003', '#000004', '#000005']);
    expect(regenerated).to.deep.equal(['#000001', current[1], '#000003', current[3], '#000005']);
  });

  it('stops forwarding controller changes after destroy', () => {
    const callback = sinon.spy();
    bridge.subscribe(callback);
    callback.resetHistory();
    bridge.destroy();
    controller.setBaseColorIndex(2);
    expect(callback.called).to.be.false;
  });
});

describe('color-wheel primary (base) color via swatch rail bridge', () => {
  let controller;
  let bridge;

  afterEach(() => {
    bridge?.destroy();
    controller?.destroy();
  });

  it('updates only the base color and lets the harmony recompute the rest', () => {
    controller = createController({ harmonyRule: 'ANALOGOUS' });
    bridge = createSwatchRailControllerBridge(controller);
    const before = hexes(controller.getState());
    const next = [...before];
    next[0] = '#00FF00';

    const spy = sinon.spy(controller, 'setSwatchHex');
    bridge.setState({ swatches: next.map((hex) => ({ hex })) });

    const after = controller.getState();
    expect(spy.calledOnceWithExactly(0, '#00FF00')).to.be.true;
    expect(after.swatches[0].hex).to.equal('#00FF00');
    expect(after.harmonyRule).to.equal('ANALOGOUS');
    expect(hexes(after).slice(1)).to.not.deep.equal(before.slice(1));
  });

  it('switches to CUSTOM when a non-base color is edited under a harmony', () => {
    controller = createController({ harmonyRule: 'ANALOGOUS' });
    bridge = createSwatchRailControllerBridge(controller);
    const next = hexes(controller.getState());
    next[2] = '#123456';

    bridge.setState({ swatches: next.map((hex) => ({ hex })) });

    const after = controller.getState();
    expect(after.harmonyRule).to.equal('CUSTOM');
    expect(hexes(after)).to.deep.equal(next);
    expect(after.baseColorIndex).to.equal(0);
  });

  it('clamps an out-of-range base index when swatches are replaced', () => {
    controller = createController();
    bridge = createSwatchRailControllerBridge(controller);
    bridge.setState({ swatches: [{ hex: '#111111' }, { hex: '#222222' }], baseColorIndex: 9 });
    expect(controller.getState().baseColorIndex).to.equal(1);
  });

  it('clamps a base index change to the swatch range', () => {
    controller = createController();
    bridge = createSwatchRailControllerBridge(controller);

    bridge.setState({ baseColorIndex: 99 });
    expect(controller.getState().baseColorIndex).to.equal(PALETTE.length - 1);

    bridge.setState({ baseColorIndex: -5 });
    expect(controller.getState().baseColorIndex).to.equal(0);
  });

  it('clears the base index when set to null', () => {
    controller = createController();
    bridge = createSwatchRailControllerBridge(controller);
    bridge.setState({ baseColorIndex: null });
    expect(controller.getState().baseColorIndex).to.be.null;
  });

  it('ignores a swatch update with no valid colors', () => {
    controller = createController();
    bridge = createSwatchRailControllerBridge(controller);
    bridge.setState({ swatches: [{}, { hex: null }] });
    expect(hexes(controller.getState())).to.deep.equal(PALETTE);
  });
});

describe('color-wheel primary color panel (buildPrimaryColorContent)', () => {
  let clock;
  let controller;
  let fake;

  beforeEach(() => {
    clock = sinon.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] });
    controller = createController({ baseColorIndex: 2 });
    fake = createFakeBaseColorAdapter();
  });

  afterEach(() => {
    controller.destroy();
    clock.restore();
  });

  const build = (options = {}) => buildPrimaryColorContent(controller, {
    baseColorStrings: { title: 'Base color' },
  }, { createAdapter: fake.factory, ...options });

  it('initializes the picker with the current base color', () => {
    const wrapper = build();
    const { hex, mode, options, adapter } = fake.last();
    expect(hex).to.equal(PALETTE[2]);
    expect(mode).to.equal('HEX');
    expect(options.strings).to.deep.equal({ title: 'Base color' });
    expect(wrapper.classList.contains('primary-color-content')).to.be.true;
    expect(wrapper.firstElementChild).to.equal(adapter.element);
  });

  it('falls back to red when the base swatch is missing', () => {
    controller.destroy();
    controller = createController({ baseColorIndex: 2 });
    sinon.stub(controller, 'getState').returns({ swatches: [], baseColorIndex: 0 });
    build();
    expect(fake.last().hex).to.equal('#FF0000');
  });

  it('destroys the previous picker when rebuilt', () => {
    build();
    const first = fake.last().adapter;
    build();
    expect(first.destroy.calledOnce).to.be.true;
  });

  it('coalesces rapid color changes into one base color update per frame', () => {
    build();
    const spy = sinon.spy(controller, 'setBaseColor');
    const { onColorChange } = fake.last().options;

    onColorChange({ hex: '#010101' });
    onColorChange({ hex: '#020202' });
    onColorChange({ hex: '#030303' });
    expect(spy.called).to.be.false;

    clock.tick(16);
    expect(spy.calledOnceWithExactly('#030303')).to.be.true;
    expect(controller.getState().swatches[2].hex).to.equal('#030303');
  });

  it('ignores color change events without a hex', () => {
    build();
    const spy = sinon.spy(controller, 'setBaseColor');
    fake.last().options.onColorChange({});
    fake.last().options.onColorChange(null);
    clock.tick(16);
    expect(spy.called).to.be.false;
  });

  it('flushes the pending color immediately and locks the base color when editing ends', () => {
    build();
    const spy = sinon.spy(controller, 'setBaseColor');
    const { options, adapter } = fake.last();

    options.onColorChange({ hex: '#ABCDEF' });
    options.onColorChangeEnd();

    expect(spy.calledOnceWithExactly('#ABCDEF')).to.be.true;
    // eslint-disable-next-line no-underscore-dangle
    expect(adapter.element._setLocked.calledOnceWithExactly(true)).to.be.true;

    clock.tick(16);
    expect(spy.calledOnce).to.be.true;
  });

  it('locks and unlocks the current base index in the swatch rail', () => {
    const rail = { getState: () => ({ lockedByIndex: new Set([0]) }), setState: sinon.spy() };
    build({ getSwatchRailController: () => rail });
    const { onLockChange } = fake.last().options;

    onLockChange({ locked: true });
    expect([...rail.setState.lastCall.args[0].lockedByIndex]).to.have.members([0, 2]);

    rail.getState = () => ({ lockedByIndex: new Set([0, 2]) });
    onLockChange({ locked: false });
    expect([...rail.setState.lastCall.args[0].lockedByIndex]).to.deep.equal([0]);
  });

  it('locks whichever swatch is the base when the lock is toggled', () => {
    const rail = { getState: () => ({ lockedByIndex: new Set() }), setState: sinon.spy() };
    build({ getSwatchRailController: () => rail });
    controller.setBaseColorIndex(4);

    fake.last().options.onLockChange({ locked: true });
    expect([...rail.setState.lastCall.args[0].lockedByIndex]).to.deep.equal([4]);
  });

  it('does nothing on lock change when the swatch rail is not ready', () => {
    build({ getSwatchRailController: () => null });
    expect(() => fake.last().options.onLockChange({ locked: true })).to.not.throw();
  });

  it('locking the base color through the real bridge freezes it against regeneration', () => {
    controller.setHarmonyRule('ANALOGOUS');
    const bridge = createSwatchRailControllerBridge(controller);
    build({ getSwatchRailController: () => bridge });

    fake.last().options.onLockChange({ locked: true });

    expect([...bridge.getState().lockedByIndex]).to.deep.equal([2]);
    expect(controller.getState().harmonyRule).to.equal('CUSTOM');

    const transform = makeTransformPalette(
      () => controller.getState().harmonyRule,
      () => bridge,
      () => controller.getState(),
    );
    const base = controller.getState().swatches[2].hex;
    expect(transform(['#000001', '#000002', '#000003', '#000004', '#000005'])[2]).to.equal(base);
    bridge.destroy();
  });
});
