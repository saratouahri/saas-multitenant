export type Plan = 'free' | 'pro';
export type BillingCycle = 'monthly' | 'yearly';

export const PLAN_LIMITS = {
  free: { maxMembers: 3, maxProjects: 3 },
  pro: { maxMembers: 100, maxProjects: 100 },
} as const;

export const PRO_PRICES_DZD: Record<BillingCycle, number> = {
  monthly: Number(process.env.PRO_MONTHLY_PRICE_DZD || 0),
  yearly: Number(process.env.PRO_YEARLY_PRICE_DZD || 0),
};

export function canAddMember(plan: Plan, currentCount: number) {
  return currentCount < PLAN_LIMITS[plan].maxMembers;
}

export function canAddProject(plan: Plan, currentCount: number) {
  return currentCount < PLAN_LIMITS[plan].maxProjects;
}
