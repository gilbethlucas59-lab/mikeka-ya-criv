export default async function handler(request, context) {
  return context.next();
}

export const config = {
  path: "/api/analytics/visit",
  method: "POST",
  rateLimit: {
    windowLimit: 30,
    windowSize: 60,
    aggregateBy: ["ip"],
  },
};
