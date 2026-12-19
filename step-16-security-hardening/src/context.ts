export interface Context {
  orgId: string;
  userId: string;
  role: string;
  tier: 'shared' | 'enterprise';
  requestId: string;
}