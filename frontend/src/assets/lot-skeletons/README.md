# Lot skeletons

One SVG per lot, drawn by the zoomed-in campus map when that lot is selected.
How to make one: [`docs/lot-skeleton-svg-guide.md`](../../../../docs/lot-skeleton-svg-guide.md).

## Adding a lot

1. Save the SVG here as `<code>.svg`, where `<code>` is the lot's `code` in
   `src/mocks/mockData.js` (e.g. `P30.svg`, `P1S.svg`, not the backend's `P30S`).
2. Run `npm test`. `lotSkeleton.test.js` checks every file here: the name matches a lot,
   the SVG parses, and each row has the number of stalls its `data-spots` says.

No code changes are needed: selecting the lot now zooms the map in and draws the skeleton.

## Special stalls

Add a second class to a stall's `<polygon>` to mark it. Keep the stall where it is in its row,
so spot numbers stay aligned:

| Class | Use for | Map shows |
|---|---|---|
| `stall skip` | Not a real stall (planter, pole, striped area) | Dashed outline, or green planter on lots with painted lines |
| `stall ada` | Handicap (wheelchair-symbol) stall | Blue |
| `stall loading` | Loading zone | Solid gray |

For example, to make spot 3 of `zone2` a handicap stall:

```xml
<polygon class="stall ada" data-row="zone2" data-spot="3" points="..."/>
```

Save the file and reload the page; editing an existing SVG needs no restart.
(A **new** SVG does: run `docker restart flocklite-frontend` so Vite sees it.)
Lots without a file keep the normal behavior (outlined, no zoom).

## Status

| Code | Lot | Skeleton |
|---|---|---|
| P20 | Student | ✅ |
| P1, P2, P5, P6, P15 | Student | pending |
| P1S, P4, P16, P18, P23, P24, P30, P31 | Staff | pending |
