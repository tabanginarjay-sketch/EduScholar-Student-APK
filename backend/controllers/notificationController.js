// backend/controllers/notificationController.js
const notificationModel = require('../models/notificationModel');
const pushService = require('../services/pushNotificationService');

// @desc   Get current user's notifications
// @route  GET /api/notifications
const getMyNotifications = async (req, res) => {
  try {
    const notifications = await notificationModel.findByUser(req.user.id);
    const unread = await notificationModel.unreadCount(req.user.id);
    res.json({ notifications, unreadCount: unread });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc   Get live FCM capability status, active device count, and user notification preferences
// @route  GET /api/notifications/push/status
const getPushStatus = async (req, res) => {
  try {
    const [activeDevices, preferences] = await Promise.all([
      pushService.getActiveDeviceCount(req.user.id),
      pushService.getUserNotificationPreferences(req.user.id),
    ]);
    res.json({
      fcmConfigured: pushService.isFcmConfigured(),
      provider: 'fcm-v1',
      activeDevices,
      preferences,
    });
  } catch (error) {
    console.error('[notificationController] getPushStatus error:', error);
    res.status(500).json({ message: 'Unable to check push notification status.' });
  }
};

// @desc   Register or refresh an Android/iOS FCM device token for the authenticated student
// @route  POST /api/notifications/push/register
const registerPushToken = async (req, res) => {
  try {
    const { token, platform, deviceId, deviceName } = req.body || {};
    if (!token || String(token).trim().length < 20) {
      return res.status(400).json({ message: 'Valid push device token is required.' });
    }
    const saved = await pushService.registerDeviceToken(req.user.id, {
      token,
      platform: platform || 'android',
      deviceId,
      deviceName,
    });
    const activeDevices = await pushService.getActiveDeviceCount(req.user.id);
    res.status(200).json({
      success: true,
      fcmConfigured: pushService.isFcmConfigured(),
      device: saved,
      activeDevices,
    });
  } catch (error) {
    console.error('[notificationController] registerPushToken error:', error);
    res.status(500).json({ message: 'Unable to register device for push notifications.' });
  }
};

// @desc   Invalidate/unregister a push device token (on logout or user opt-out)
// @route  DELETE /api/notifications/push/token
const unregisterPushToken = async (req, res) => {
  try {
    const token = req.body?.token || req.query?.token || '';
    const removed = await pushService.unregisterDeviceToken(req.user.id, token);
    res.json({ success: true, deactivated: removed });
  } catch (error) {
    console.error('[notificationController] unregisterPushToken error:', error);
    res.status(500).json({ message: 'Unable to unregister push device token.' });
  }
};

// @desc   Get notification preferences for the authenticated student
// @route  GET /api/notifications/preferences
const getNotificationPreferences = async (req, res) => {
  try {
    const preferences = await pushService.getUserNotificationPreferences(req.user.id);
    res.json({
      success: true,
      fcmConfigured: pushService.isFcmConfigured(),
      preferences,
    });
  } catch (error) {
    console.error('[notificationController] getNotificationPreferences error:', error);
    res.status(500).json({ message: 'Unable to load notification preferences.' });
  }
};

// @desc   Update notification preferences for the authenticated student
// @route  PUT /api/notifications/preferences
const updateNotificationPreferences = async (req, res) => {
  try {
    const preferences = await pushService.saveUserNotificationPreferences(req.user.id, req.body || {});
    res.json({
      success: true,
      fcmConfigured: pushService.isFcmConfigured(),
      preferences,
    });
  } catch (error) {
    console.error('[notificationController] updateNotificationPreferences error:', error);
    res.status(500).json({ message: 'Unable to save notification preferences.' });
  }
};

// @desc   Mark a notification as read
// @route  PATCH /api/notifications/:id/read
const markRead = async (req, res) => {
  try {
    const notification = await notificationModel.markRead(req.params.id, req.user.id);
    if (!notification) return res.status(404).json({ message: 'Notification not found' });
    res.json(notification);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc   Mark all notifications as read
// @route  PATCH /api/notifications/read-all
const markAllRead = async (req, res) => {
  try {
    const count = await notificationModel.markAllRead(req.user.id);
    res.json({ message: 'All notifications marked read', updated: count });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

module.exports = {
  getMyNotifications,
  getPushStatus,
  registerPushToken,
  unregisterPushToken,
  getNotificationPreferences,
  updateNotificationPreferences,
  markRead,
  markAllRead,
};
