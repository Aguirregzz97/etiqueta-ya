# Admin order page redesign (`/admin/pedidos/[id]`)

Goal: staff spot everything at a glance. Priority of jobs: print → ship →
payment & invoice → customer.

- Header unchanged (back, number, customer, paid ago, total, email preview).
- Summary strip under the header: chips (stage, delivery, production
  sheets, guía, factura) linking to their section, and **Avisos**: every
  warning of the order in one list (errors first, red; warnings amber),
  each linking to its section; hidden when empty. Details stay in the
  sections.
- Main column, numbered sections with a one-line status beside the title:
  1. **Imprimir**: custom label lines with their print block first, then
     catalog lines under "Del inventario".
  2. **Enviar**: address | quote + guía + pickup (pickup orders: one line).
  3. **Pago y factura**: amounts + Stripe | invoice card.
  4. **Cliente**: one compact row (name, email, phone, WhatsApp).
  Then "Actividad completa" (collapsed).
- Right column unchanged (status, timeline, emails).
- Statuses and warnings come from one pure, unit-tested `orderOverview()`;
  the page is split into small components. Print block and invoice card
  internals unchanged; e2e test ids kept.
