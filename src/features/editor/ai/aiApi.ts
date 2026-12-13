import { apiFetch } from '@/shared/lib/apiClient';
import { AiStatusSchema, SuggestResponseSchema, type SuggestRequestBody } from './aiTypes';

export const fetchAiStatus = () => apiFetch('/ai/status', AiStatusSchema);

export const requestSuggestions = (body: SuggestRequestBody) =>
  apiFetch('/ai/suggest', SuggestResponseSchema, { method: 'POST', body: JSON.stringify(body) });
