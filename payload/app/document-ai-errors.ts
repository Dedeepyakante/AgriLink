// Return only safe categories; never expose provider bodies or credentials.
export function classifyProviderError(status: number, payload: unknown): string {
  const error = (payload as {error?: {code?: string; type?: string}} | null)?.error;
  const code = error?.code;
  if (status === 401 || status === 403 || status === 404) return 'provider_configuration';
  if (status === 429) {
    if (code === 'credit_balance_exhausted') return 'provider_quota';
    if (['project_spend_limit_exceeded', 'organization_spend_limit_exceeded'].includes(code || '')) return 'provider_spend_limit';
    if (code === 'organization_usage_limit_exceeded') return 'provider_usage_limit';
    if (code === 'insufficient_quota' || error?.type === 'insufficient_quota') return 'provider_quota';
    if (['rate_limit_exceeded', 'slow_down'].includes(code || '') || error?.type === 'rate_limit_error') return 'provider_rate_limit';
    return 'provider_limit';
  }
  return status === 400 || status === 422 ? 'provider_request' : 'provider_unavailable';
}
