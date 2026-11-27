// Same rules as the backend. Whole rupees only.
export const lateCharge = (expected, actual, dailyRate, policy = { graceHours: 0, multiplier: 1 }) => {
  const late = (actual.getTime() - expected.getTime()) / 36e5;
  if (late <= policy.graceHours) return 0;
  return Math.round(Math.ceil(late / 24) * dailyRate * policy.multiplier);
};
// ASSUMPTION: unpaid rent and extra charges are taken from the deposit first; the rest is refunded, or collected if the deposit is not enough.
export function computeSettlement({ depositHeld, unpaidRental, charges }) {
  const owed = Math.max(0, unpaidRental) + charges.reduce((a, b) => a + b, 0);
  return { owed, depositApplied: Math.min(depositHeld, owed), refund: Math.max(0, depositHeld - owed), extraDue: Math.max(0, owed - depositHeld) };
}
