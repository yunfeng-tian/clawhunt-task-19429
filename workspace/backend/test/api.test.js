/**
 * Existing backend tests (shipped with the workspace).
 *
 * They cover behaviour that already works in the initial state and must keep working
 * after any change: seed data, default paging, item filtering, input validation.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { openDb } from '../src/db.js';
import { createApp } from '../src/app.js';

let db;
let app;

beforeEach(() => {
  db = openDb(':memory:');
  app = createApp(db);
});

afterEach(() => {
  db.close();
});

describe('task board api', () => {
  it('seeds 60 tasks deterministically', () => {
    expect(db.prepare('SELECT COUNT(*) AS c FROM tasks').get().c).toBe(60);

    const first = db.prepare('SELECT * FROM tasks WHERE id = 1').get();
    expect(first.title).toBe('登录页表单校验 #1');
    expect(first.status).toBe('todo');
    expect(first.project).toBe('alpha');
    expect(first.created_at).toBe('2026-01-01T00:00:00.000Z');

    const second = db.prepare('SELECT * FROM tasks WHERE id = 2').get();
    expect(second.status).toBe('in_progress');
    expect(second.project).toBe('bravo');

    const last = db.prepare('SELECT * FROM tasks WHERE id = 60').get();
    expect(last.title).toBe('导出报表 #60');
    expect(last.status).toBe('blocked');
    expect(last.project).toBe('echo');
  });

  it('lists the first page with default paging and fields', async () => {
    const res = await request(app).get('/api/tasks').expect(200);
    expect(res.body.page).toBe(1);
    expect(res.body.pageSize).toBe(10);
    expect(res.body.total).toBe(60);
    expect(res.body.items).toHaveLength(10);
    expect(res.body.items.map((t) => t.id)).toEqual([
      60, 59, 58, 57, 56, 55, 54, 53, 52, 51,
    ]);
    for (const task of res.body.items) {
      expect(task).toEqual(
        expect.objectContaining({
          id: expect.any(Number),
          title: expect.any(String),
          description: expect.any(String),
          status: expect.any(String),
          project: expect.any(String),
          createdAt: expect.any(String),
          updatedAt: expect.any(String),
        }),
      );
    }
  });

  it('filters items by status and project', async () => {
    const byStatus = await request(app).get('/api/tasks?status=todo').expect(200);
    expect(byStatus.body.items).toHaveLength(10);
    expect(byStatus.body.items.every((t) => t.status === 'todo')).toBe(true);

    const byProject = await request(app).get('/api/tasks?project=bravo').expect(200);
    expect(byProject.body.items).toHaveLength(10);
    expect(byProject.body.items.every((t) => t.project === 'bravo')).toBe(true);

    const both = await request(app)
      .get('/api/tasks?status=done&project=alpha')
      .expect(200);
    expect(both.body.items).toHaveLength(3);
    expect(
      both.body.items.every((t) => t.status === 'done' && t.project === 'alpha'),
    ).toBe(true);
  });

  it('rejects invalid query parameters and unknown task', async () => {
    await request(app).get('/api/tasks?status=nope').expect(400);
    await request(app).get('/api/tasks?project=nope').expect(400);
    await request(app).get('/api/tasks?page=0').expect(400);
    await request(app).get('/api/tasks?page=abc').expect(400);
    await request(app).get('/api/tasks?pageSize=0').expect(400);
    await request(app).get('/api/tasks?pageSize=51').expect(400);

    await request(app).get('/api/tasks/999999').expect(404);
    const one = await request(app).get('/api/tasks/1').expect(200);
    expect(one.body.id).toBe(1);
    expect(one.body.title).toBe('登录页表单校验 #1');
  });
});
