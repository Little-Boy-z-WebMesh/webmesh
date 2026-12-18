// Serialize the same reviewed facts in the browser and on each provider.
// Stamp the departure once. Midnight or a later page refresh cannot move a reservation.
export function departureDate(certificate) {
  const issued = certificate.expires - 15 * 60_000;
  return new Date(issued + (24 + 7) * 3600_000).toISOString().slice(0, 10);
}
export function approvedFacts(site, action, args) {
  const { requestId, choice, benefit } = args;
  const { certificate, offer, claim, hotel } = choice;
  return JSON.stringify([
    "waymesh.receipt.v1",
    site,
    action,
    requestId,
    certificate.trip,
    certificate.flight,
    certificate.cancellation_token,
    certificate.expires,
    departureDate(certificate),
    offer.code,
    offer.departure,
    offer.arrival,
    offer.fee,
    ...(benefit
      ? [
          claim,
          hotel,
          benefit.claimId,
          benefit.payout,
          benefit.checkIn,
          benefit.fee,
        ]
      : []),
  ]);
}
export function receiptSummary(site, args) {
  const {
    choice: { offer, claim, hotel },
    benefit,
  } = args;
  return site === "air"
    ? offer.code + " · " + offer.departure + " · $" + offer.fee
    : [
        claim ? benefit.claimId + " paid +$" + benefit.payout : "",
        hotel ? "Check-in " + benefit.checkIn : "",
      ]
        .filter(Boolean)
        .join(" · ");
}
