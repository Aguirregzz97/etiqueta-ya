# Artwork margin and sheet-based quantity: design

**Date:** 2026-11-30
**Builds on:** `2026-11-30-tabloid-pricing-design.md`

## Margen

Customers pick the label size first. A margin adds an unprinted border **inside** that size and shrinks the artwork. The label size, cut line, sheet layout and price stay the same.

- **Presets.** The chips under Tamaño are *Sin margen*, *1/16 in*, *1/8 in* and *1/4 in*. In cm mode they read 0.16, 0.32 and 0.64 cm. The default is *Sin margen*.
- **Shape.** The artwork area is the label's shape inset evenly by the margin, centred:
  - Rectangle: a smaller rectangle.
  - Rounded: a smaller rounded rectangle with a concentric corner radius of `max(0, 0.125 − margin)`.
  - Circle: a smaller circle.
  - Oval: a smaller oval with radii `rx − m`, `ry − m`.
- **Fill.** The border is left in the material's colour (paper white or BOPP white). The artwork fills its area and crops at the edges, as it does today.
- **Limits.** A preset is disabled when it would leave less than **0.25 in** of artwork on the short side, i.e. when `margin > (min(w, h) − 0.25) / 2`. If a size change makes the current margin invalid, it drops to the largest preset that still fits.
- **Production.** Today the margin is visual only; when orders reach production, send `marginIn` with the artwork so prepress applies it.
- **Where it shows.** The margin is drawn in the Etiqueta view, the Planilla view and the 3D view, and listed as a "Margen" row in the order summary.

## Cantidad

- **Minimum labels.** `MIN_SHEETS × perSheet`. For a 3×2 in label that is 840.
- **Chips.** The chips show label counts for **40, 50, 100 and 200 planillas**. For 3×2 in they read 840 · 1,050 · 2,100 · 4,200. They update when size or shape changes.
- **The input.** It shows the effective quantity, `max(requested, minimum)`. If the customer types or keeps a number below the minimum, the input shows the minimum and a note reads: "Mínimo para esta medida: 40 planillas (840 etiquetas)." The stored request is kept, so if a size change raises and later lowers the minimum, the customer's own number comes back.
- **Too many labels.** Anything over 1,000,000 shows the "contáctanos" hint only when the input really is over the cap. Malformed input such as "1,5" is simply rejected.
- **Price.** It is unchanged: `sheets = max(40, ceil(labels / perSheet))`.
