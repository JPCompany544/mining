export interface ActivityEvent {
  id: string;
  visitor_id: string;
  user_id?: string | null;
  user_email?: string | null;
  action: string;
  label: string;
  page: string;
  details?: Record<string, unknown> | null;
  created_at: string;
}

const MAX_MEMORY_EVENTS = 250;
const memoryEvents: ActivityEvent[] = [];

export function saveMemoryActivity(event: ActivityEvent): void {
  memoryEvents.unshift(event);
  if (memoryEvents.length > MAX_MEMORY_EVENTS) {
    memoryEvents.length = MAX_MEMORY_EVENTS;
  }
}

export function getMemoryActivity(): ActivityEvent[] {
  return [...memoryEvents];
}
