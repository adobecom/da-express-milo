# Color Wheel

## Initial loading state

`createLoadingScreen.js` paints a responsive skeleton only if initialization is
still pending after 120 ms, avoiding a skeleton flash on warm-cache loads.
It reuses Explore's `ax-color-loading-shimmer`
animation and reduced-motion behavior without changing Explore's component.
The authored headline is moved, not cloned, into the loading sidebar and then
into the completed tool. Skeleton shapes are decorative and never focusable.

The block sets `aria-busy` while initializing and keeps the unfinished tool hidden.
The section CSS override keeps the section and authored headline visible before
Milo finishes decorating its section. The headline stays in place until the
skeleton appears or the completed tool adopts it. Success and failure both cancel
the loading timer, remove any skeleton, and clear
`aria-busy`; failure preserves the authored headline.

Run the loading lifecycle and section-visibility regressions with:

```sh
npm exec --no -- wtr test/blocks/color-wheel/color-wheel.test.js --port=2172 --node-resolve
```
