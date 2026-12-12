# Color Wheel

## Initial loading state

`createLoadingScreen.js` paints a responsive skeleton before asynchronous dependencies
and placeholders finish loading. It reuses Explore's `ax-color-loading-shimmer`
animation and reduced-motion behavior without changing Explore's component.
The authored headline is moved, not cloned, into the loading sidebar and then
into the completed tool. Skeleton shapes are decorative and never focusable.

The block sets `aria-busy` while initializing and keeps the unfinished tool hidden.
The loading-only section CSS override lets the skeleton paint before Milo finishes
decorating its section. Success and failure both remove the skeleton and clear
`aria-busy`; failure preserves the authored headline.

Run the loading lifecycle and section-visibility regressions with:

```sh
npm exec --no -- wtr test/blocks/color-wheel/color-wheel.test.js --port=2172 --node-resolve
```
