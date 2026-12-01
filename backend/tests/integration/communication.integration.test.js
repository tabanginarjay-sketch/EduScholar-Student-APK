import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const request = require('supertest');
const testDb = require('../helpers/testDb');
const app = require('../../index');

describe('Backend Integration: Communication (Notifications, Announcements, Tickets, Messaging)', () => {
  const createdUserIds = [];

  beforeAll(async () => {
    await testDb.ensureIsolatedTestDb();
  });

  afterAll(async () => {
    await testDb.cleanupTestUsers(createdUserIds);
  });

  it('retrieves notifications, tracks unread count, and marks single and all notifications read', async () => {
    const { user: student, token } = await testDb.createTestUser({ emailPrefix: 'notifstudent' });
    createdUserIds.push(student.id);

    // Unauthorized blocked
    expect((await request(app).get('/api/notifications')).status).toBe(401);

    // Seed 2 synthetic unread notifications in isolated test DB
    const n1 = await testDb.pool.query(
      `INSERT INTO notifications (user_id, title, message, type, is_read, category)
       VALUES ($1, 'Test Notification 1', 'Document screened.', 'info', false, 'system') RETURNING id`,
      [student.id]
    );
    await testDb.pool.query(
      `INSERT INTO notifications (user_id, title, message, type, is_read, category)
       VALUES ($1, 'Test Notification 2', 'Deadline reminder.', 'warning', false, 'system')`,
      [student.id]
    );

    const list1 = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${token}`);
    expect(list1.status).toBe(200);
    expect(list1.body.unreadCount).toBe(2);
    expect(list1.body.notifications.length).toBeGreaterThanOrEqual(2);

    // Mark single read
    const markOne = await request(app)
      .patch(`/api/notifications/${n1.rows[0].id}/read`)
      .set('Authorization', `Bearer ${token}`);
    expect(markOne.status).toBe(200);

    const list2 = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${token}`);
    expect(list2.body.unreadCount).toBe(1);

    // Mark all read
    const markAll = await request(app)
      .patch('/api/notifications/read-all')
      .set('Authorization', `Bearer ${token}`);
    expect(markAll.status).toBe(200);

    const list3 = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${token}`);
    expect(list3.body.unreadCount).toBe(0);
  });

  it('allows reading announcements while restricting announcement creation strictly to staff/admin', async () => {
    const { user: student, token: studentToken } = await testDb.createTestUser({ emailPrefix: 'annstudent' });
    const { user: staff, token: staffToken } = await testDb.createTestUser({
      role: 'admin',
      emailPrefix: 'annstaff',
      name: 'QCYDO Comms Staff',
    });
    createdUserIds.push(student.id, staff.id);

    // Student blocked from broadcasting announcements (403)
    const studentPost = await request(app)
      .post('/api/communication/announcements')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ title: 'Blocked', message: 'Not allowed' });
    expect(studentPost.status).toBe(403);

    // Staff broadcasts announcement (201)
    const title = `Synthetic Announcement ${testDb.uniqueSuffix()}`;
    const staffPost = await request(app)
      .post('/api/communication/announcements')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        title,
        message: 'Testing official announcement feed delivery.',
        targetGroup: 'All Students',
        priority: 'normal',
      });
    expect(staffPost.status).toBe(201);

    // Public/student read returns the newly created announcement
    const getAnn = await request(app).get('/api/communication/announcements');
    expect(getAnn.status).toBe(200);
    expect(getAnn.body.success).toBe(true);
    expect(getAnn.body.data.some((a) => a.title === title)).toBe(true);
  });

  it('manages support tickets with max-3 queue limit, cross-student isolation, and staff-only status updates', async () => {
    const { user: studentA, token: tokenA } = await testDb.createTestUser({ emailPrefix: 'ticketa' });
    const { user: studentB, token: tokenB } = await testDb.createTestUser({ emailPrefix: 'ticketb' });
    const { user: staff, token: staffToken } = await testDb.createTestUser({
      role: 'admin',
      emailPrefix: 'ticketstaff',
      name: 'Support Officer',
    });
    createdUserIds.push(studentA.id, studentB.id, staff.id);

    // Unauthorized blocked
    expect((await request(app).get('/api/tickets')).status).toBe(401);

    // Create 3 tickets (maximum allowed for student)
    let firstTicketId = null;
    for (let i = 1; i <= 3; i++) {
      const res = await request(app)
        .post('/api/tickets')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          subject: `Synthetic Inquiry #${i}`,
          category: 'Document Verification',
          description: `Testing ticket queue slot ${i}.`,
        });
      expect(res.status).toBe(201);
      if (i === 1) firstTicketId = res.body.data.id;
    }

    // 4th active ticket rejected (400)
    const fourth = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        subject: 'Over Limit Inquiry',
        category: 'General Inquiry',
        description: 'Should be rejected due to 3-ticket limit.',
      });
    expect(fourth.status).toBe(400);
    expect(fourth.body.message).toMatch(/maximum of 3/i);

    // Cross-student read blocked (403)
    const crossRead = await request(app)
      .get(`/api/tickets/${firstTicketId}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(crossRead.status).toBe(403);

    // Student cannot update ticket status (403)
    const studentPatch = await request(app)
      .patch(`/api/tickets/${firstTicketId}/status`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ status: 'Resolved' });
    expect(studentPatch.status).toBe(403);

    // Staff updates status cleanly (200)
    const staffPatch = await request(app)
      .patch(`/api/tickets/${firstTicketId}/status`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ status: 'Resolved', resolutionRemarks: 'Verified and closed.' });
    expect(staffPatch.status).toBe(200);
  });

  it('sends and retrieves messages in conversation threads during PHT support hours, enforces strict student routing, and blocks after-hours student chat', async () => {
    const { user: student, token } = await testDb.createTestUser({ emailPrefix: 'msgstudent' });
    const { user: admin, token: adminToken } = await testDb.createTestUser({
      role: 'admin',
      emailPrefix: 'msgadmin',
    });
    createdUserIds.push(student.id, admin.id);

    expect((await request(app).get('/api/communication/conversations')).status).toBe(401);

    const expectedConvId = `conv-student-${student.id}`;

    // 1. Inside official PHT support hours (10:00 AM PHT = 02:00 UTC)
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-12-01T02:00:00.000Z'));

      // Even if a student passes a spoofed conversationId, service must route strictly to conv-student-<id>
      const sendRes = await request(app)
        .post('/api/communication/messages')
        .set('Authorization', `Bearer ${token}`)
        .send({
          conversationId: 'conv-student-999999',
          message: 'Hello QCYDO support, checking my test thread.',
          recipientRole: 'admin',
        });
      expect(sendRes.status).toBe(201);
      expect(sendRes.body.success).toBe(true);
      expect(sendRes.body.data.conversation_id).toBe(expectedConvId);

      // Admin replies on the student's thread
      const replyRes = await request(app)
        .post('/api/communication/messages')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          conversationId: expectedConvId,
          message: 'Received your inquiry, test scholar.',
          recipientId: student.id,
          recipientRole: 'student',
        });
      expect(replyRes.status).toBe(201);

      const historyRes = await request(app)
        .get(`/api/communication/messages/${expectedConvId}`)
        .set('Authorization', `Bearer ${token}`);
      expect(historyRes.status).toBe(200);
      expect(historyRes.body.data.some((m) => m.message.includes('checking my test thread'))).toBe(true);
      expect(historyRes.body.data.some((m) => m.message.includes('Received your inquiry'))).toBe(true);

      const convRes = await request(app)
        .get('/api/communication/conversations')
        .set('Authorization', `Bearer ${token}`);
      expect(convRes.status).toBe(200);
      expect(convRes.body.success).toBe(true);

      // 2. Outside official PHT support hours (9:00 PM PHT = 13:00 UTC) -> student send must be rejected
      vi.setSystemTime(new Date('2026-12-01T13:00:00.000Z'));
      const afterHoursRes = await request(app)
        .post('/api/communication/messages')
        .set('Authorization', `Bearer ${token}`)
        .send({
          conversationId: expectedConvId,
          message: 'After-hours message attempt',
          recipientRole: 'admin',
        });
      expect(afterHoursRes.status).toBeGreaterThanOrEqual(400);
      expect(afterHoursRes.body.success).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});
