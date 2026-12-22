# One pay link per phone per day (not live yet)

These two edge functions are ready but NOT deployed. Deploying them needs Somya's yes.

- dispatch-order: at OFD, asks ofd-pay-link first. If the same phone has other orders that day,
  it waits until all are OFD, then makes one total link (cancelling the per-order links).
  A one-order day runs the old per-order link code unchanged.
- generate-invoice: a re-invoice after OFD asks ofd-pay-link first, so a total link and a new
  per-order link can't both be payable.

Live already: public.ofd_link_plan (sql/ofd_link_plan_one_link_per_phone_day.sql) and the
ofd-pay-link edge function (nothing calls it until these two are deployed).
