export const offers = [
  { code: "VS-104", departure: "07:00", arrival: "08:25", fee: 0 },
  { code: "VS-218", departure: "11:30", arrival: "12:55", fee: 0 },
  { code: "VS-316", departure: "16:00", arrival: "17:25", fee: 20 },
];
export const coverage = { claimId: "CLM-882", payout: 150 };

export const checkIns = ["10:00", "14:30", "19:00"];
export function publicFacts(air) {
  return air
    ? [
        "VS-402 · Cancelled by airline",
        ...offers.map(
          (o) => o.code + " · " + o.departure + " · $" + o.fee + " change fee",
        ),
      ]
    : [
        "Policy ST-882 · Airline cancellations",
        "$" + coverage.payout + " benefit with valid signed proof",
        "Flexible hotel arrival · $0 change fee",
        "Check-in depends on new arrival time",
      ];
}
