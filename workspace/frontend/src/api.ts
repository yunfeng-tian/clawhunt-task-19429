export interface Task {
  id: number;
  title: string;
  description: string;
  status: string;
  project: string;
  createdAt: string;
  updatedAt: string;
}

export interface TaskPage {
  items: Task[];
  total: number;
  page: number;
  pageSize: number;
}

export interface TaskQuery {
  status?: string;
  project?: string;
  page: number;
  pageSize: number;
}

export function buildTasksUrl(query: TaskQuery): string {
  const params = new URLSearchParams();
  if (query.status) params.set('status', query.status);
  if (query.project) params.set('project', query.project);
  params.set('page', String(query.page));
  params.set('pageSize', String(query.pageSize));
  return `/api/tasks?${params.toString()}`;
}

export async function fetchTasks(query: TaskQuery): Promise<TaskPage> {
  const res = await fetch(buildTasksUrl(query));
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as TaskPage;
}
