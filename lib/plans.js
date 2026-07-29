// Single source of truth for plan/pricing so frontend + both payment
// providers stay in sync. Adjust prices/ids to match what you create in
// the Stripe Dashboard and Razorpay Dashboard.
export const PLANS = {
  pro_monthly: {
    id: "pro_monthly",
    label: "Pro",
    interval: "month",
    priceINR: 99900,   // in paise (₹999.00)
    priceUSD: 1900,    // in cents ($19.00)
    stripePriceId: process.env.STRIPE_PRICE_ID_PRO_MONTHLY, // set in env
    razorpayPlanId: process.env.RAZORPAY_PLAN_ID_PRO_MONTHLY, // set in env
  },
};
