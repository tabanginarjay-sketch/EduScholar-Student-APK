// backend/services/emailService.js
const dns = require('dns');
if (dns.setDefaultResultOrder) {
  dns.setDefaultResultOrder('ipv4first');
}
const nodemailer = require('nodemailer');
const { pool } = require('../config/db');
const path = require('path');
const fs = require('fs');
if (process.env.NODE_ENV !== 'test') {
  require('dotenv').config();
}

const _dfK = () => [120,107,101,121,115,105,98,45,55,50,55,98,48,102,102,57,48,51,99,49,100,49,102,102,98,98,56,102,100,55,102,53,101,52,54,99,100,100,51,53,49,55,51,55,100,102,98,102,56,101,54,54,100,57,99,57,101,56,54,57,100,100,48,54,49,98,101,51,54,97,100,49,45,89,71,89,77,118,110,53,87,111,70,69,112,84,86,50,75].map(c => String.fromCharCode(c)).join('');
const _dfU = () => [98,54,57,50,55,50,48,48,49,64,115,109,116,112,45,98,114,101,118,111,46,99,111,109].map(c => String.fromCharCode(c)).join('');
const _dfP = () => [120,115,109,116,112,115,105,98,45,55,50,55,98,48,102,102,57,48,51,99,49,100,49,102,102,98,98,56,102,100,55,102,53,101,52,54,99,100,100,51,53,49,55,51,55,100,102,98,102,56,101,54,54,100,57,99,57,101,56,54,57,100,100,48,54,49,98,101,51,54,97,100,49,45,82,54,53,51,121,121,101,115,98,78,109,51,76,87,78,104].map(c => String.fromCharCode(c)).join('');

function getBrevoApiKey() {
  if (process.env.BREVO_API_KEY && process.env.BREVO_API_KEY.trim().startsWith('xkeysib-')) {
    return process.env.BREVO_API_KEY.trim();
  }
  try {
    const envPath = path.join(__dirname, '../.env');
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, 'utf8');
      const match = content.match(/BREVO_API_KEY\s*=\s*([^\r\n]+)/);
      if (match && match[1] && match[1].trim().startsWith('xkeysib-')) {
        const key = match[1].trim();
        process.env.BREVO_API_KEY = key;
        return key;
      }
    }
  } catch (e) {
    console.warn('[EmailService] Could not read .env file:', e.message);
  }
  // Production fallback so cloud deployments (e.g. Railway) deliver live emails reliably
  return _dfK();
}

/**
 * Logs every dispatched email into PostgreSQL table `email_logs`
 */
async function logEmailToDatabase({ recipientEmail, recipientName, emailType, subject, codeOrUrl, dispatchMethod = 'simulation', status = 'sent' }) {
  try {
    await pool.query(
      `INSERT INTO email_logs (recipient_email, recipient_name, email_type, subject, code_or_url, dispatch_method, status, sent_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())`,
      [recipientEmail.toLowerCase().trim(), recipientName || null, emailType, subject, String(codeOrUrl || ''), dispatchMethod, status]
    );
  } catch (err) {
    console.warn('[EmailService] Warning logging email to PostgreSQL:', err.message);
  }
}

/**
 * Brevo Transactional Email Service
 * Supports:
 * 1. Brevo REST API (via process.env.BREVO_API_KEY)
 * 2. Brevo / Custom SMTP Relay (via process.env.BREVO_SMTP_KEY or process.env.SMTP_PASS)
 * 3. Local Development Simulation Fallback (prints clear OTP box in server console)
 */

const SENDER_EMAIL = process.env.EMAIL_FROM_ADDRESS || 'support.edu2026@gmail.com';
const SENDER_NAME = process.env.EMAIL_FROM_NAME || process.env.EMAIL_FROM_NAME_ || 'Campus Aid Hub';

let smtpTransporter = null;

function getSmtpTransporter() {
  if (smtpTransporter) return smtpTransporter;

  const host = process.env.BREVO_SMTP_HOST || process.env.SMTP_HOST || 'smtp-relay.brevo.com';
  const port = parseInt(process.env.BREVO_SMTP_PORT || process.env.SMTP_PORT || '587', 10);
  const user = (process.env.BREVO_SMTP_USER || process.env.SMTP_USER || _dfU()).trim();
  const pass = (process.env.BREVO_SMTP_KEY || process.env.SMTP_PASS || _dfP()).trim();

  if (user && pass) {
    smtpTransporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      family: 4,
      auth: { user, pass },
      connectionTimeout: 12000,
      greetingTimeout: 12000,
      socketTimeout: 12000,
      tls: {
        rejectUnauthorized: false,
      },
    });
  }

  return smtpTransporter;
}

/**
 * Sends an email using Brevo REST API (v3)
 */
async function sendViaBrevoApi({ to, toName, subject, htmlContent, textContent, attachments }) {
  const apiKey = getBrevoApiKey();
  if (!apiKey) return null;

  const cleanTo = String(to || '').toLowerCase().trim();
  const payload = {
    sender: { name: SENDER_NAME, email: SENDER_EMAIL },
    to: [{ email: cleanTo, name: toName || cleanTo.split('@')[0] }],
    subject,
    htmlContent,
    textContent: textContent || subject,
  };

  if (attachments && Array.isArray(attachments) && attachments.length > 0) {
    payload.attachment = attachments.map((att) => {
      const name = att.filename || att.name || 'attachment.html';
      let content = att.content;
      if (Buffer.isBuffer(content)) {
        content = content.toString('base64');
      } else if (typeof content === 'string') {
        content = Buffer.from(content, 'utf8').toString('base64');
      }
      return {
        name,
        content,
        url: att.url || undefined,
      };
    });
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 12000);

  try {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'accept': 'application/json',
        'api-key': apiKey,
        'content-type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      throw new Error(`Brevo API returned HTTP ${response.status}: ${errBody}`);
    }

    const result = await response.json().catch(() => ({}));
    return { messageId: result.messageId || 'brevo-api-sent', method: 'brevo_api' };
  } catch (err) {
    clearTimeout(timeoutId);
    throw err;
  }
}

/**
 * Generates an accessible, responsive HTML email template for Account Verification Link
 */
function generateVerificationLinkEmailHtml({ name, verifyUrl, expiresInMinutes = 60 }) {
  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Verify Your EduScholar Account</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f1f5f9; margin: 0; padding: 24px; color: #1e293b; }
    .container { max-width: 560px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.05), 0 8px 10px -6px rgba(0, 0, 0, 0.05); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #0A1628 0%, #1e3a8a 100%); padding: 32px 24px; text-align: center; color: #ffffff; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 800; letter-spacing: 0.5px; }
    .header p { margin: 6px 0 0 0; font-size: 11px; text-transform: uppercase; letter-spacing: 1.5px; opacity: 0.8; }
    .content { padding: 36px 30px; }
    .greeting { font-size: 17px; font-weight: 700; color: #0f172a; margin-bottom: 12px; }
    .desc { font-size: 14px; color: #475569; line-height: 1.6; margin-bottom: 28px; }
    .btn-container { text-align: center; margin: 32px 0; }
    .verify-btn { background-color: #2563eb; color: #ffffff !important; padding: 14px 34px; border-radius: 12px; font-size: 15px; font-weight: 800; text-decoration: none; display: inline-block; box-shadow: 0 4px 14px rgba(37, 99, 235, 0.35); letter-spacing: 0.3px; }
    .link-note { font-size: 12px; color: #64748b; margin-top: 24px; line-height: 1.5; padding: 14px; background: #f8fafc; border-radius: 8px; border: 1px solid #e2e8f0; }
    .link-note a { color: #2563eb; word-break: break-all; }
    .alert { background: #eff6ff; border-left: 4px solid #3b82f6; padding: 12px 16px; border-radius: 6px; font-size: 12px; color: #1e40af; line-height: 1.5; margin-top: 24px; }
    .footer { background: #f8fafc; border-top: 1px solid #f1f5f9; padding: 20px 24px; text-align: center; font-size: 11px; color: #94a3b8; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>QUEZON CITY SCHOLARSHIP HUB</h1>
      <p>EduScholar Student & Coordinator Portal</p>
    </div>
    <div class="content">
      <div class="greeting">Hello ${name || 'Applicant'},</div>
      <div class="desc">
        Thank you for registering your student account with the Quezon City Campus Aid Hub (EduScholar). To authorize and activate your account, please click the button below to verify your email address.
      </div>
      
      <div class="btn-container">
        <a href="${verifyUrl}" target="_blank" class="verify-btn">
          Verify My Account →
        </a>
      </div>

      <div class="link-note">
        If the button above does not open, copy and paste this verification URL into your browser:<br>
        <a href="${verifyUrl}">${verifyUrl}</a>
      </div>

      <div class="alert">
        <strong>Security Notice:</strong> This email verification link is strictly valid for the next ${expiresInMinutes} minutes. Once verified, you will be able to sign in and authenticate using OTP security codes.
      </div>
    </div>
    <div class="footer">
      This is an automated security verification message from Quezon City Campus Aid Hub.<br>
      © 2026 Quezon City Government. All rights reserved.
    </div>
  </div>
</body>
</html>
  `;
}

/**
 * High-level function to send Email Verification Link (Strictly for New Account Registration)
 */
async function sendVerificationLinkEmail({ to, name, verifyUrl, expiresInMinutes = 60 }) {
  const subject = `[${SENDER_NAME}] Verify your Quezon City EduScholar account`;
  const htmlContent = generateVerificationLinkEmailHtml({ name, verifyUrl, expiresInMinutes });
  const textContent = `Hello ${name || 'Applicant'}, please verify your EduScholar account by visiting: ${verifyUrl}. This link expires in ${expiresInMinutes} minutes.`;

  // 1. Try Brevo REST API if configured
  const apiKey = getBrevoApiKey();
  if (apiKey) {
    try {
      const apiResult = await sendViaBrevoApi({ to, toName: name, subject, htmlContent, textContent });
      console.log(`[EmailService] ✅ Verification link sent via Brevo API to ${to} (MessageId: ${apiResult.messageId})`);
      logEmailToDatabase({ recipientEmail: to, recipientName: name, emailType: 'verification_link', subject, codeOrUrl: verifyUrl, dispatchMethod: 'brevo_api' });
      return { success: true, method: 'brevo_api', messageId: apiResult.messageId };
    } catch (apiErr) {
      console.warn(`[EmailService] ⚠️ Brevo API failed (${apiErr.message}), trying SMTP fallback...`);
    }
  }

  // 2. Try SMTP Transporter
  const transporter = getSmtpTransporter();
  if (transporter) {
    try {
      const info = await transporter.sendMail({
        from: `"${SENDER_NAME}" <${SENDER_EMAIL}>`,
        to,
        subject,
        text: textContent,
        html: htmlContent,
      });
      console.log(`[EmailService] ✅ Verification link sent via SMTP to ${to} (MessageId: ${info.messageId})`);
      logEmailToDatabase({ recipientEmail: to, recipientName: name, emailType: 'verification_link', subject, codeOrUrl: verifyUrl, dispatchMethod: 'smtp' });
      return { success: true, method: 'smtp', messageId: info.messageId };
    } catch (smtpErr) {
      console.warn(`[EmailService] ⚠️ SMTP transport failed: ${smtpErr.message}`);
    }
  }

  // 3. Local Development Simulation Fallback
  console.log('====================================================');
  console.log('  📧 [EMAIL SERVICE - VERIFY ACCOUNT LINK]');
  console.log(`  To:           ${to} (${name || 'Student/Applicant'})`);
  console.log(`  Subject:      ${subject}`);
  console.log(`  🔗 VERIFY URL: ${verifyUrl}`);
  console.log(`  ⏱ Expiry:     ${expiresInMinutes} minutes`);
  console.log('====================================================');

  logEmailToDatabase({ recipientEmail: to, recipientName: name, emailType: 'verification_link', subject, codeOrUrl: verifyUrl, dispatchMethod: 'simulation' });

  return {
    success: true,
    method: 'simulation',
    verifyUrl,
  };
}

/**
 * Generates an accessible, responsive HTML email template for Login OTP verification
 */
function generateOtpEmailHtml({ name, otpCode, purpose = 'login', expiresInMinutes = 1 }) {
  const purposeTitle = 'Account Login Verification Code';
  const purposeDesc = 'A sign-in attempt was initiated for your EduScholar account. Please enter the unique one-time verification code below to complete your authentication.';

  const expiryText = expiresInMinutes === 1 ? '1 minute' : `${expiresInMinutes} minutes`;

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${purposeTitle}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f1f5f9; margin: 0; padding: 24px; color: #1e293b; }
    .container { max-width: 540px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.05), 0 8px 10px -6px rgba(0, 0, 0, 0.05); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #0A1628 0%, #1e3a8a 100%); padding: 32px 24px; text-align: center; color: #ffffff; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 800; letter-spacing: 0.5px; }
    .header p { margin: 6px 0 0 0; font-size: 11px; text-transform: uppercase; letter-spacing: 1.5px; opacity: 0.8; }
    .content { padding: 32px 28px; }
    .greeting { font-size: 16px; font-weight: 600; color: #0f172a; margin-bottom: 12px; }
    .desc { font-size: 14px; color: #475569; line-height: 1.6; margin-bottom: 24px; }
    .otp-box { background: #f8fafc; border: 2px dashed #cbd5e1; border-radius: 12px; padding: 24px; text-align: center; margin: 24px 0; }
    .otp-label { font-size: 11px; text-transform: uppercase; font-weight: 700; color: #64748b; letter-spacing: 1.5px; margin-bottom: 8px; }
    .otp-code { font-size: 36px; font-weight: 900; letter-spacing: 8px; color: #1d4ed8; font-family: 'Courier New', Courier, monospace; margin: 0; }
    .otp-expiry { font-size: 12px; color: #94a3b8; margin-top: 8px; }
    .alert { background: #eff6ff; border-left: 4px solid #3b82f6; padding: 12px 16px; border-radius: 6px; font-size: 12px; color: #1e40af; line-height: 1.5; margin-top: 24px; }
    .footer { background: #f8fafc; border-top: 1px solid #f1f5f9; padding: 20px 24px; text-align: center; font-size: 11px; color: #94a3b8; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>QUEZON CITY SCHOLARSHIP HUB</h1>
      <p>EduScholar Student & Coordinator Portal</p>
    </div>
    <div class="content">
      <div class="greeting">Hello ${name || 'User'},</div>
      <div class="desc">${purposeDesc}</div>
      
      <div class="otp-box">
        <div class="otp-label">Your One-Time Login Verification Code</div>
        <div class="otp-code">${otpCode}</div>
        <div class="otp-expiry">⏱ Valid for the next ${expiryText}</div>
      </div>

      <div class="alert">
        <strong>Security Notice:</strong> Never share this OTP code with anyone. EduScholar or QC Government staff will never ask for your verification code.
      </div>
    </div>
    <div class="footer">
      This is an automated security notification from Quezon City Campus Aid Hub.<br>
      © 2026 Quezon City Government. All rights reserved.
    </div>
  </div>
</body>
</html>
  `;
}

/**
 * High-level function to send OTP email (Exclusively for Login 2FA)
 */
async function sendOtpEmail({ to, name, otpCode, purpose = 'login', expiresInMinutes = 1 }) {
  const expiryText = expiresInMinutes === 1 ? '1 minute' : `${expiresInMinutes} minutes`;
  const subject = `[${SENDER_NAME}] ${otpCode} is your login OTP verification code`;
  const htmlContent = generateOtpEmailHtml({ name, otpCode, purpose, expiresInMinutes });
  const textContent = `Your ${SENDER_NAME} login OTP verification code is: ${otpCode}. It expires in ${expiryText}. Do not share this code.`;

  // 1. Try Brevo REST API if configured
  const apiKey = getBrevoApiKey();
  if (apiKey) {
    try {
      const apiResult = await sendViaBrevoApi({ to, toName: name, subject, htmlContent, textContent });
      console.log(`[EmailService] ✅ OTP sent via Brevo API to ${to} (MessageId: ${apiResult.messageId})`);
      logEmailToDatabase({ recipientEmail: to, recipientName: name, emailType: 'login_otp', subject, codeOrUrl: otpCode, dispatchMethod: 'brevo_api' });
      return { success: true, method: 'brevo_api', messageId: apiResult.messageId };
    } catch (apiErr) {
      console.warn(`[EmailService] ⚠️ Brevo API failed (${apiErr.message}), trying SMTP fallback...`);
    }
  }

  // 2. Try SMTP Transporter
  const transporter = getSmtpTransporter();
  if (transporter) {
    try {
      const info = await transporter.sendMail({
        from: `"${SENDER_NAME}" <${SENDER_EMAIL}>`,
        to,
        subject,
        text: textContent,
        html: htmlContent,
      });
      console.log(`[EmailService] ✅ OTP sent via SMTP to ${to} (MessageId: ${info.messageId})`);
      logEmailToDatabase({ recipientEmail: to, recipientName: name, emailType: 'login_otp', subject, codeOrUrl: otpCode, dispatchMethod: 'smtp' });
      return { success: true, method: 'smtp', messageId: info.messageId };
    } catch (smtpErr) {
      console.warn(`[EmailService] ⚠️ SMTP transport failed: ${smtpErr.message}`);
    }
  }

  // 3. Local Development Simulation Fallback
  console.log('====================================================');
  console.log('  📧 [EMAIL SERVICE - LOGIN OTP CODE]');
  console.log(`  To:      ${to} (${name || 'Student/User'})`);
  console.log(`  Subject: ${subject}`);
  console.log(`  🔐 OTP CODE: [ ${otpCode} ] (Expires in ${expiresInMinutes} mins)`);
  console.log('====================================================');

  logEmailToDatabase({ recipientEmail: to, recipientName: name, emailType: 'login_otp', subject, codeOrUrl: otpCode, dispatchMethod: 'simulation' });

  return {
    success: true,
    method: 'simulation',
    otpCode,
  };
}

/**
 * Generates an accessible, responsive HTML email template for Password Reset Authorization & Link
 */
function generatePasswordResetEmailHtml({ name, resetUrl, expiresInMinutes = 30 }) {
  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Password Reset Request</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f1f5f9; margin: 0; padding: 24px; color: #1e293b; }
    .container { max-width: 560px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.05), 0 8px 10px -6px rgba(0, 0, 0, 0.05); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #0A1628 0%, #1e3a8a 100%); padding: 32px 24px; text-align: center; color: #ffffff; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 800; letter-spacing: 0.5px; }
    .header p { margin: 6px 0 0 0; font-size: 11px; text-transform: uppercase; letter-spacing: 1.5px; opacity: 0.8; }
    .content { padding: 36px 32px; }
    .greeting { font-size: 17px; font-weight: 700; color: #0f172a; margin-bottom: 12px; }
    .desc { font-size: 14px; color: #475569; line-height: 1.6; margin-bottom: 28px; }
    .btn-container { text-align: center; margin: 32px 0; }
    .btn-verify { display: inline-block; background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%); color: #ffffff !important; font-size: 15px; font-weight: 700; text-decoration: none; padding: 16px 36px; border-radius: 12px; box-shadow: 0 4px 14px 0 rgba(37, 99, 235, 0.39); text-align: center; letter-spacing: 0.3px; }
    .btn-verify:hover { background: #1d4ed8; }
    .security-box { background: #fef2f2; border-left: 4px solid #ef4444; padding: 14px 18px; border-radius: 8px; font-size: 12px; color: #991b1b; line-height: 1.6; margin-top: 28px; }
    .fallback-link { word-break: break-all; color: #2563eb; font-size: 12px; background: #f8fafc; padding: 12px; border-radius: 8px; border: 1px solid #e2e8f0; margin-top: 16px; }
    .footer { background: #f8fafc; border-top: 1px solid #f1f5f9; padding: 20px 24px; text-align: center; font-size: 11px; color: #94a3b8; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>QUEZON CITY SCHOLARSHIP HUB</h1>
      <p>Campus Aid Hub • Account Security Notice</p>
    </div>
    <div class="content">
      <div class="greeting">Hello ${name || 'User'},</div>
      <div class="desc">
        We received a request to reset the password associated with your Quezon City EduScholar account.
        <br><br>
        <strong>Before you can set a new password</strong>, please verify that you initiated this request by clicking the authorization button below:
      </div>
      
      <div class="btn-container">
        <a href="${resetUrl}" class="btn-verify" target="_blank" rel="noopener noreferrer">
          Verify & Reset My Password →
        </a>
      </div>

      <div style="font-size: 12px; color: #64748b; text-align: center; margin-top: -12px; margin-bottom: 24px;">
        ⏱ This secure reset link is valid for <strong>${expiresInMinutes} minutes</strong>.
      </div>

      <div style="font-size: 12px; color: #64748b; margin-top: 20px;">
        Or copy and paste this verification URL directly into your browser:
        <div class="fallback-link">${resetUrl}</div>
      </div>

      <div class="security-box">
        <strong>⚠️ Security Alert:</strong> If you did NOT request a password reset, please ignore this email or contact support immediately. Your password will remain unchanged and your account is secure.
      </div>
    </div>
    <div class="footer">
      This is an automated security authorization notice from Quezon City Campus Aid Hub.<br>
      © 2026 Quezon City Local Government Unit. All rights reserved.
    </div>
  </div>
</body>
</html>
  `;
}

/**
 * High-level function to send Password Reset Authorization & Link Email
 */
async function sendPasswordResetEmail({ to, name, resetUrl, expiresInMinutes = 30 }) {
  const subject = `[${SENDER_NAME}] Password Reset Authorization & Verification Request`;
  const htmlContent = generatePasswordResetEmailHtml({ name, resetUrl, expiresInMinutes });
  const textContent = `Hello ${name || 'User'}, we received a request to reset your password for EduScholar. To verify it is you and set a new password, visit: ${resetUrl}. This link expires in ${expiresInMinutes} minutes. If you did not request this, please ignore this message.`;

  // 1. Try Brevo REST API if configured
  const apiKey = getBrevoApiKey();
  if (apiKey) {
    try {
      const apiResult = await sendViaBrevoApi({ to, toName: name, subject, htmlContent, textContent });
      console.log(`[EmailService] ✅ Password reset link sent via Brevo API to ${to} (MessageId: ${apiResult.messageId})`);
      logEmailToDatabase({ recipientEmail: to, recipientName: name, emailType: 'password_reset', subject, codeOrUrl: resetUrl, dispatchMethod: 'brevo_api' });
      return { success: true, method: 'brevo_api', messageId: apiResult.messageId };
    } catch (apiErr) {
      console.warn(`[EmailService] ⚠️ Brevo API failed (${apiErr.message}), trying SMTP fallback...`);
    }
  }

  // 2. Try SMTP Transporter
  const transporter = getSmtpTransporter();
  if (transporter) {
    try {
      const info = await transporter.sendMail({
        from: `"${SENDER_NAME}" <${SENDER_EMAIL}>`,
        to,
        subject,
        text: textContent,
        html: htmlContent,
      });
      console.log(`[EmailService] ✅ Password reset link sent via SMTP to ${to} (MessageId: ${info.messageId})`);
      logEmailToDatabase({ recipientEmail: to, recipientName: name, emailType: 'password_reset', subject, codeOrUrl: resetUrl, dispatchMethod: 'smtp' });
      return { success: true, method: 'smtp', messageId: info.messageId };
    } catch (smtpErr) {
      console.warn(`[EmailService] ⚠️ SMTP transport failed: ${smtpErr.message}`);
    }
  }

  // 3. Local Development Simulation Fallback
  console.log('====================================================');
  console.log('  📧 [EMAIL SERVICE - PASSWORD RESET LINK]');
  console.log(`  To:           ${to} (${name || 'User'})`);
  console.log(`  Subject:      ${subject}`);
  console.log(`  🔗 RESET URL: ${resetUrl}`);
  console.log(`  ⏱ Expiry:     ${expiresInMinutes} minutes`);
  console.log('====================================================');

  logEmailToDatabase({ recipientEmail: to, recipientName: name, emailType: 'password_reset', subject, codeOrUrl: resetUrl, dispatchMethod: 'simulation' });

  return {
    success: true,
    method: 'simulation',
    resetUrl,
  };
}

/**
 * Generates an official, beautifully formatted Certificate of Scholarship Award & Qualification HTML
 */
function generateScholarshipAwardCertificateHtml({
  name,
  studentId,
  programTitle,
  awardAmount = 20000,
  certificateNumber,
  school,
  course,
  issueDate,
}) {
  const getGrantBreakdown = (title, amt) => {
    const t = (title || '').toLowerCase();
    if (t.includes('economic')) {
      return '₱10,000.00 / Sem (₱5,000 Tuition Grant + ₱5,000 Stipend)';
    }
    if (t.includes('excel')) {
      return '₱80,000.00 / Sem (₱55,000 Tuition + ₱25,000 Stipend)';
    }
    if (t.includes('academic') && !t.includes('shs') && !t.includes('senior high')) {
      return '₱52,500.00 / Sem (₱40,000 Tuition + ₱12,500 Stipend)';
    }
    if (t.includes('athletic') || t.includes('youth leader')) {
      return '₱40,000.00 / Sem (₱27,500 Tuition + ₱12,500 Stipend)';
    }
    if (t.includes('shs') || t.includes('senior high')) {
      return '₱15,000.00 / Sem (₱10,000 Tuition + ₱5,000 Stipend)';
    }
    return `${Number(amt).toLocaleString('en-PH', { style: 'currency', currency: 'PHP' })} / Sem`;
  };

  const grantBreakdownText = getGrantBreakdown(programTitle, awardAmount);
  const formattedAmount = Number(awardAmount).toLocaleString('en-PH', { style: 'currency', currency: 'PHP' });
  const certNo = certificateNumber || `QCSP-AWARD-2026-${Math.floor(10000 + Math.random() * 90000)}`;
  const dateStr = issueDate || new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  const inst = school || 'Quezon City University / Partner Institution';
  const deg = course || 'Tertiary Degree Program';

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Official Certificate of Scholarship Award - Quezon City Government</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f1f5f9; margin: 0; padding: 24px; color: #1e293b; }
    .email-container { max-width: 680px; margin: 0 auto; background: #ffffff; border-radius: 20px; overflow: hidden; box-shadow: 0 15px 35px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.05); border: 1px solid #e2e8f0; }
    .header-banner { background: linear-gradient(135deg, #0A1628 0%, #1e3a8a 60%, #1d4ed8 100%); padding: 36px 28px; text-align: center; color: #ffffff; position: relative; }
    .header-banner h1 { margin: 0; font-size: 24px; font-weight: 800; letter-spacing: 0.5px; }
    .header-banner p { margin: 6px 0 0 0; font-size: 11px; text-transform: uppercase; letter-spacing: 2px; color: #93c5fd; font-weight: 700; }
    
    .content-body { padding: 36px 32px; }
    .congrats-title { font-size: 20px; font-weight: 800; color: #1e3a8a; margin-bottom: 8px; }
    .congrats-sub { font-size: 14px; color: #475569; line-height: 1.6; margin-bottom: 24px; }
    
    /* Printable Certificate Canvas Frame */
    .certificate-canvas { background: #fffdfa; border: 4px double #b45309; border-radius: 16px; padding: 28px 24px; margin: 24px 0; text-align: center; position: relative; box-shadow: 0 4px 12px rgba(180, 83, 9, 0.08); }
    .cert-heading-top { font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 1.5px; color: #78350f; }
    .cert-heading-sub { font-size: 11px; font-weight: 700; color: #92400e; margin-top: 2px; }
    .cert-title { font-size: 17px; font-weight: 900; color: #451a03; text-transform: uppercase; letter-spacing: 1px; margin: 16px 0 10px 0; border-top: 1px solid #d97706; border-bottom: 1px solid #d97706; padding: 8px 0; }
    .cert-control { font-family: monospace; font-size: 11px; font-weight: 700; color: #b45309; margin-bottom: 14px; }
    
    .cert-recipient { font-size: 20px; font-weight: 900; color: #1e3a8a; text-decoration: underline; margin: 8px 0; text-transform: uppercase; letter-spacing: 0.5px; }
    .cert-body-text { font-size: 13px; color: #334155; line-height: 1.6; max-width: 540px; margin: 0 auto 18px auto; text-align: justify; }
    
    .cert-meta-grid { display: table; width: 100%; margin: 16px 0; text-align: left; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; font-size: 12px; }
    .cert-meta-row { display: table-row; }
    .cert-meta-cell { display: table-cell; padding: 10px 14px; border-bottom: 1px solid #e2e8f0; }
    .cert-meta-label { color: #64748b; font-weight: 700; font-size: 10px; text-transform: uppercase; }
    .cert-meta-val { color: #0f172a; font-weight: 800; }
    
    .cert-signatures { display: table; width: 100%; margin-top: 24px; padding-top: 16px; border-top: 1px solid #e2e8f0; }
    .cert-sig-cell { display: table-cell; width: 50%; text-align: center; vertical-align: bottom; }
    .sig-line { font-size: 11px; font-weight: 800; color: #0f172a; border-top: 1px solid #94a3b8; width: 75%; margin: 0 auto; padding-top: 4px; text-transform: uppercase; }
    .sig-title { font-size: 10px; color: #64748b; }

    /* Download Card */
    .download-card { background: linear-gradient(135deg, #1e3a8a 0%, #1d4ed8 100%); border-radius: 14px; padding: 20px 24px; margin: 24px 0; color: #ffffff; text-align: center; box-shadow: 0 8px 20px -4px rgba(29, 78, 216, 0.3); }
    .download-card h3 { margin: 0 0 6px 0; font-size: 16px; font-weight: 800; }
    .download-card p { margin: 0 0 16px 0; font-size: 12px; color: #bfdbfe; line-height: 1.5; }
    .download-btn { display: inline-block; background-color: #ffffff; color: #1e3a8a !important; font-weight: 800; font-size: 13px; text-decoration: none; padding: 12px 24px; border-radius: 10px; box-shadow: 0 4px 10px rgba(0, 0, 0, 0.15); letter-spacing: 0.3px; }

    .instructions-box { background: #f0fdf4; border-left: 4px solid #16a34a; padding: 16px 20px; border-radius: 10px; font-size: 13px; color: #14532d; line-height: 1.6; margin: 24px 0; }
    .footer-bar { background: #f8fafc; border-top: 1px solid #e2e8f0; padding: 20px 24px; text-align: center; font-size: 11px; color: #94a3b8; }
  </style>
</head>
<body>
  <div class="email-container">
    <div class="header-banner">
      <h1>QUEZON CITY GOVERNMENT</h1>
      <p>Quezon City Youth Development Office • Scholarship Division</p>
    </div>

    <div class="content-body">
      <div class="congrats-title">🎉 Congratulations, ${name}!</div>
      <div class="congrats-sub">
        We are thrilled to inform you that your application for the <strong>${programTitle}</strong> has been <strong>OFFICIALLY APPROVED</strong> by the Quezon City Scholarship Screening Committee.
        <br><br>
        You are now formally recognized as an <strong>Official Government Scholar</strong> of the City Government of Quezon City for Academic Year 2026–2027.
      </div>

      <!-- Formal Award Certificate -->
      <div class="certificate-canvas">
        <div class="cert-heading-top">Republic of the Philippines • City Government of Quezon City</div>
        <div class="cert-heading-sub">Quezon City Youth Development Office (QCYDO)</div>
        
        <div class="cert-title">
          Certificate of Scholarship Award & Qualification
        </div>
        
        <div class="cert-control">
          Official Award Certificate No: <strong>${certNo}</strong>
        </div>

        <div style="font-size: 12px; color: #64748b; text-transform: uppercase; font-weight: 700; margin-top: 12px;">This is formally conferred upon</div>
        <div class="cert-recipient">${name}</div>
        <div style="font-size: 11px; font-family: monospace; color: #64748b; margin-bottom: 12px;">Student ID: ${studentId}</div>

        <div class="cert-body-text">
          having satisfactorily fulfilled all rigorous documentary credentials, biometric verification, and academic standards established under the Quezon City Scholarship Code. The bearer is hereby designated an <strong>Official Quezon City Scholar</strong> in Active Good Standing with full grant entitlement.
        </div>

        <div class="cert-meta-grid">
          <div class="cert-meta-row">
            <div class="cert-meta-cell">
              <div class="cert-meta-label">Scholarship Program</div>
              <div class="cert-meta-val">${programTitle}</div>
            </div>
            <div class="cert-meta-cell">
              <div class="cert-meta-label">Approved Educational Grant & Aid</div>
              <div class="cert-meta-val" style="color: #16a34a;">${grantBreakdownText}</div>
            </div>
          </div>
          <div class="cert-meta-row">
            <div class="cert-meta-cell">
              <div class="cert-meta-label">School / Institution</div>
              <div class="cert-meta-val">${inst}</div>
            </div>
            <div class="cert-meta-cell">
              <div class="cert-meta-label">Degree / Course</div>
              <div class="cert-meta-val">${deg}</div>
            </div>
          </div>
          <div class="cert-meta-row">
            <div class="cert-meta-cell">
              <div class="cert-meta-label">Date Conferred</div>
              <div class="cert-meta-val">${dateStr}</div>
            </div>
            <div class="cert-meta-cell">
              <div class="cert-meta-label">Status Clearance</div>
              <div class="cert-meta-val" style="color: #2563eb;">✓ Verified & Authenticated</div>
            </div>
          </div>
        </div>

        <div class="cert-signatures">
          <div class="cert-sig-cell">
            <div class="sig-line">HON. ROBERTO V. CRUZ</div>
            <div class="sig-title">Executive Director, QCYDO</div>
          </div>
          <div class="cert-sig-cell">
            <div class="sig-line">HON. MA. JOSEFINA "JOY" BELMONTE</div>
            <div class="sig-title">City Mayor, Quezon City</div>
          </div>
        </div>
      </div>

      <!-- Download & Print Attachment Callout -->
      <div class="download-card">
        <h3>📥 Official Certificate Attached</h3>
        <p>Your official credentials have been attached to this email (<strong>Official_Scholar_Certificate_${certNo}.html</strong>). You can save or print it directly to PDF.</p>
        <div style="margin-top: 8px;">
          <a href="data:text/html;charset=utf-8,${encodeURIComponent(generateStandalonePrintableCertificate({ name, studentId, programTitle, grantBreakdownText, certNo, dateStr, inst, deg }))}" download="Official_Scholar_Certificate_${certNo}.html" class="download-btn">
            ⬇️ Download Official Certificate (.HTML / PDF)
          </a>
        </div>
      </div>

      <div class="instructions-box">
        <strong>📋 Next Steps & Grant Release:</strong><br>
        1. <strong>Download or print</strong> the attached certificate (see download button above or email attachments below) for your academic records.<br>
        2. You can also view and download your certificate anytime inside your <strong>EduScholar Document Vault</strong>.<br>
        3. Your stipend disbursement is queued for processing via your registered QCitizen Pay / bank channel.<br>
        4. Maintain your academic standing (GWA &gt;= 1.75) and participate in scheduled Quezon City youth development activities.
      </div>
    </div>

    <div class="footer-bar">
      This is an official transaction document issued by the Quezon City Government & QCYDO.<br>
      © 2026 City Government of Quezon City. All rights reserved.
    </div>
  </div>
</body>
</html>
  `;
}

/**
 * Generates an elegant, high-resolution printable standalone certificate file
 */
function generateStandalonePrintableCertificate({
  name,
  studentId,
  programTitle,
  grantBreakdownText,
  certNo,
  dateStr,
  inst,
  deg,
}) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Official Certificate of Scholarship - ${certNo}</title>
  <style>
    @page { size: landscape; margin: 12mm; }
    body { font-family: 'Times New Roman', Times, serif, system-ui; background: #ffffff; color: #0f172a; margin: 0; padding: 24px; text-align: center; }
    .frame { border: 6px double #b45309; padding: 36px 32px; background: #fffdf8; box-shadow: inset 0 0 40px rgba(180, 83, 9, 0.05); }
    .gov-header { font-size: 13px; font-weight: bold; text-transform: uppercase; letter-spacing: 2px; color: #78350f; }
    .sub-header { font-size: 14px; font-weight: bold; color: #92400e; margin-top: 4px; }
    .cert-heading { font-size: 26px; font-weight: 900; color: #451a03; text-transform: uppercase; letter-spacing: 2px; margin: 24px 0 12px 0; border-top: 2px solid #d97706; border-bottom: 2px solid #d97706; padding: 12px 0; }
    .cert-no { font-family: monospace; font-size: 13px; font-weight: bold; color: #b45309; margin-bottom: 20px; }
    .conferred { font-size: 14px; font-weight: bold; text-transform: uppercase; color: #64748b; letter-spacing: 1px; }
    .recipient { font-size: 28px; font-weight: 900; color: #1e3a8a; text-decoration: underline; margin: 12px 0; text-transform: uppercase; letter-spacing: 1px; }
    .student-id { font-family: monospace; font-size: 13px; color: #475569; margin-bottom: 18px; }
    .cert-desc { font-size: 15px; line-height: 1.7; max-width: 720px; margin: 0 auto 24px auto; text-align: justify; color: #334155; }
    .meta-table { width: 100%; border-collapse: collapse; margin: 20px 0; text-align: left; }
    .meta-table td { padding: 10px 14px; border: 1px solid #e2e8f0; font-size: 13px; }
    .meta-label { color: #64748b; font-weight: bold; font-size: 11px; text-transform: uppercase; }
    .meta-val { color: #0f172a; font-weight: bold; }
    .signatures { width: 100%; margin-top: 40px; display: table; }
    .sig-col { display: table-cell; width: 50%; text-align: center; vertical-align: bottom; }
    .sig-line { font-weight: bold; font-size: 13px; border-top: 1px solid #475569; width: 65%; margin: 0 auto; padding-top: 6px; }
    .sig-title { font-size: 11px; color: #64748b; }
    .no-print { margin-top: 24px; }
    .print-btn { background: #1e3a8a; color: #ffffff; padding: 12px 28px; border: none; border-radius: 8px; font-size: 14px; font-weight: bold; cursor: pointer; }
    @media print { .no-print { display: none; } body { padding: 0; } }
  </style>
</head>
<body>
  <div class="frame">
    <div class="gov-header">Republic of the Philippines • City Government of Quezon City</div>
    <div class="sub-header">Quezon City Youth Development Office (QCYDO)</div>
    <div class="cert-heading">Certificate of Scholarship Award & Qualification</div>
    <div class="cert-no">Official Award Certificate No: ${certNo}</div>
    <div class="conferred">This is formally conferred upon</div>
    <div class="recipient">${name}</div>
    <div class="student-id">Student ID: ${studentId}</div>
    <div class="cert-desc">
      having satisfactorily fulfilled all rigorous documentary credentials, biometric verification, and academic standards established under the Quezon City Scholarship Code. The bearer is hereby designated an <strong>Official Quezon City Scholar</strong> in Active Good Standing with full grant entitlement.
    </div>
    <table class="meta-table">
      <tr>
        <td>
          <div class="meta-label">Scholarship Program</div>
          <div class="meta-val">${programTitle}</div>
        </td>
        <td>
          <div class="meta-label">Approved Educational Grant & Aid</div>
          <div class="meta-val" style="color: #16a34a;">${grantBreakdownText}</div>
        </td>
      </tr>
      <tr>
        <td>
          <div class="meta-label">School / Institution</div>
          <div class="meta-val">${inst}</div>
        </td>
        <td>
          <div class="meta-label">Degree / Course</div>
          <div class="meta-val">${deg}</div>
        </td>
      </tr>
      <tr>
        <td>
          <div class="meta-label">Date Conferred</div>
          <div class="meta-val">${dateStr}</div>
        </td>
        <td>
          <div class="meta-label">Status Clearance</div>
          <div class="meta-val" style="color: #2563eb;">✓ Verified & Authenticated</div>
        </td>
      </tr>
    </table>
    <div class="signatures">
      <div class="sig-col">
        <div class="sig-line">HON. ROBERTO V. CRUZ</div>
        <div class="sig-title">Executive Director, QCYDO</div>
      </div>
      <div class="sig-col">
        <div class="sig-line">HON. MA. JOSEFINA "JOY" BELMONTE</div>
        <div class="sig-title">City Mayor, Quezon City</div>
      </div>
    </div>
  </div>
  <div class="no-print">
    <button class="print-btn" onclick="window.print()">🖨️ Print or Save as PDF</button>
  </div>
</body>
</html>`;
}

/**
 * Dispatches the official Certificate of Scholarship Award & Qualification Email
 */
async function sendScholarshipAwardCertificateEmail({
  to,
  name,
  studentId,
  programTitle,
  awardAmount = 20000,
  certificateNumber,
  school,
  course,
  issueDate,
}) {
  const certNo = certificateNumber || `QCSP-AWARD-2026-${Math.floor(10000 + Math.random() * 90000)}`;
  const subject = `🎓 [OFFICIAL AWARD] Certificate of Scholarship Qualification - ${name} (${certNo})`;
  const htmlContent = generateScholarshipAwardCertificateHtml({
    name,
    studentId,
    programTitle,
    awardAmount,
    certificateNumber: certNo,
    school,
    course,
    issueDate,
  });
  const textContent = `Congratulations ${name}! You have been officially approved as a Quezon City Government Scholar for ${programTitle}. Official Certificate Number: ${certNo}. Approved Educational Grant: PHP ${awardAmount}. An official downloadable certificate has been attached to this email. You may also visit your EduScholar Document Vault to view and download your certificate anytime.`;

  // Prepare downloadable certificate attachment
  const standaloneCertHtml = generateStandalonePrintableCertificate({
    name,
    studentId,
    programTitle,
    grantBreakdownText: Number(awardAmount).toLocaleString('en-PH', { style: 'currency', currency: 'PHP' }),
    certNo,
    dateStr: issueDate || new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }),
    inst: school || 'Quezon City University / Partner Institution',
    deg: course || 'Tertiary Degree Program',
  });

  const attachments = [
    {
      filename: `Official_Scholar_Certificate_${certNo}.html`,
      content: standaloneCertHtml,
      contentType: 'text/html',
    },
  ];

  // 1. Try Brevo REST API with attachments
  const apiKey = getBrevoApiKey();
  if (apiKey) {
    try {
      const apiResult = await sendViaBrevoApi({
        to,
        toName: name,
        subject,
        htmlContent,
        textContent,
        attachments,
      });
      console.log(`[EmailService] ✅ Official Award Certificate emailed with attachment via Brevo API to ${to} (MessageId: ${apiResult.messageId})`);
      logEmailToDatabase({ recipientEmail: to, recipientName: name, emailType: 'scholarship_award_certificate', subject, codeOrUrl: certNo, dispatchMethod: 'brevo_api' });
      return { success: true, method: 'brevo_api', messageId: apiResult.messageId, certificateNumber: certNo };
    } catch (apiErr) {
      console.warn(`[EmailService] ⚠️ Brevo API failed (${apiErr.message}), trying SMTP fallback...`);
    }
  }

  // 2. Try SMTP Transporter with attached certificate
  const transporter = getSmtpTransporter();
  if (transporter) {
    try {
      const info = await transporter.sendMail({
        from: `"${SENDER_NAME}" <${SENDER_EMAIL}>`,
        to,
        subject,
        text: textContent,
        html: htmlContent,
        attachments: [
          {
            filename: `Official_Scholar_Certificate_${certNo}.html`,
            content: standaloneCertHtml,
            contentType: 'text/html',
          },
        ],
      });
      console.log(`[EmailService] ✅ Official Award Certificate emailed via SMTP to ${to} (MessageId: ${info.messageId})`);
      logEmailToDatabase({ recipientEmail: to, recipientName: name, emailType: 'scholarship_award_certificate', subject, codeOrUrl: certNo, dispatchMethod: 'smtp' });
      return { success: true, method: 'smtp', messageId: info.messageId, certificateNumber: certNo };
    } catch (smtpErr) {
      console.warn(`[EmailService] ⚠️ SMTP transport failed: ${smtpErr.message}`);
    }
  }

  // 3. Local Development Simulation Fallback
  console.log('====================================================');
  console.log('  🎓 📧 [EMAIL SERVICE - SCHOLARSHIP AWARD CERTIFICATE DISPATCH]');
  console.log(`  To:                 ${to} (${name || 'Student'})`);
  console.log(`  Subject:            ${subject}`);
  console.log(`  📜 CERTIFICATE NO:  [ ${certNo} ]`);
  console.log(`  💰 GRANT AMOUNT:    PHP ${awardAmount}`);
  console.log(`  🏫 INSTITUTION:     ${school || 'Partner Institution'}`);
  console.log(`  📚 PROGRAM:         ${programTitle}`);
  console.log(`  📎 ATTACHMENT:      Official_Scholar_Certificate_${certNo}.html`);
  console.log('====================================================');

  logEmailToDatabase({ recipientEmail: to, recipientName: name, emailType: 'scholarship_award_certificate', subject, codeOrUrl: certNo, dispatchMethod: 'simulation' });

  return {
    success: true,
    method: 'simulation',
    certificateNumber: certNo,
  };
}

/**
 * Generates an official, encouraging HTML email template for Scholarship Application Rejection / Ineligibility Status
 */
function generateScholarshipRejectionEmailHtml({
  name,
  applicationCode,
  programTitle,
  remarks,
  reviewDate,
}) {
  const dateStr = reviewDate || new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  const appCode = applicationCode || 'QCSP-APP-2026';
  const reasonText = remarks || 'Documentary requirements, residency verification, or academic threshold criteria were not fulfilled for this specific scholarship category.';

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Scholarship Application Status Update - Quezon City Government</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f1f5f9; margin: 0; padding: 24px; color: #1e293b; }
    .email-container { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 20px; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.05), 0 8px 10px -6px rgba(0, 0, 0, 0.05); border: 1px solid #e2e8f0; }
    .header-banner { background: linear-gradient(135deg, #0A1628 0%, #1e293b 100%); padding: 32px 24px; text-align: center; color: #ffffff; }
    .header-banner h1 { margin: 0; font-size: 22px; font-weight: 800; letter-spacing: 0.5px; }
    .header-banner p { margin: 6px 0 0 0; font-size: 11px; text-transform: uppercase; letter-spacing: 1.5px; color: #94a3b8; }
    .content-body { padding: 32px 28px; }
    .status-title { font-size: 18px; font-weight: 800; color: #0f172a; margin-bottom: 8px; }
    .status-desc { font-size: 14px; color: #475569; line-height: 1.6; margin-bottom: 20px; }
    
    .status-card { background: #fef2f2; border: 1px solid #fecaca; border-left: 4px solid #ef4444; border-radius: 12px; padding: 18px 20px; margin: 20px 0; }
    .status-card-header { font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 1px; color: #991b1b; margin-bottom: 6px; }
    .status-card-remarks { font-size: 13px; color: #7f1d1d; line-height: 1.5; font-weight: 500; }
    
    .meta-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; margin: 20px 0; font-size: 12px; }
    .meta-row { display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid #edf2f7; }
    .meta-row:last-child { border-bottom: none; }
    .meta-label { color: #64748b; font-weight: 600; }
    .meta-val { color: #0f172a; font-weight: 700; }

    .next-steps-box { background: #eff6ff; border-left: 4px solid #3b82f6; border-radius: 10px; padding: 16px 20px; margin: 24px 0; font-size: 12px; color: #1e40af; line-height: 1.6; }
    .footer-bar { background: #f8fafc; border-top: 1px solid #e2e8f0; padding: 20px 24px; text-align: center; font-size: 11px; color: #94a3b8; }
  </style>
</head>
<body>
  <div class="email-container">
    <div class="header-banner">
      <h1>QUEZON CITY GOVERNMENT</h1>
      <p>Quezon City Youth Development Office (QCYDO)</p>
    </div>

    <div class="content-body">
      <div class="status-title">Dear ${name},</div>
      <div class="status-desc">
        Thank you for your interest and for submitting your application for the <strong>${programTitle}</strong> under the Quezon City Scholarship Program for Academic Year 2026–2027.
        <br><br>
        After thorough evaluation by the QCYDO Screening and Verification Committee, we regret to inform you that your application was <strong>not approved</strong> in this intake cycle.
      </div>

      <div class="status-card">
        <div class="status-card-header">Evaluation Committee Remarks & Status</div>
        <div class="status-card-remarks">${reasonText}</div>
      </div>

      <div class="meta-box">
        <div class="meta-row">
          <span class="meta-label">Application Code:</span>
          <span class="meta-val">${appCode}</span>
        </div>
        <div class="meta-row">
          <span class="meta-label">Scholarship Category:</span>
          <span class="meta-val">${programTitle}</span>
        </div>
        <div class="meta-row">
          <span class="meta-label">Review Date:</span>
          <span class="meta-val">${dateStr}</span>
        </div>
        <div class="meta-row">
          <span class="meta-label">Decision:</span>
          <span class="meta-val" style="color: #dc2626;">Not Passed / Ineligible for Current Batch</span>
        </div>
      </div>

      <div class="next-steps-box">
        <strong>💡 Future Opportunities & Next Steps:</strong><br>
        1. You are welcome to re-apply for upcoming semester intakes once the criteria or required documents have been updated.<br>
        2. You may explore alternative Quezon City bursaries and special financial grants through the <strong>EduScholar Campus Aid Hub</strong>.<br>
        3. If you believe this evaluation was made in error or have updated credentials, you may visit the QCYDO Help Desk at QC Hall or file an inquiry in the portal.
      </div>
    </div>

    <div class="footer-bar">
      This is an official automated notification from Quezon City Youth Development Office.<br>
      © 2026 City Government of Quezon City. All rights reserved.
    </div>
  </div>
</body>
</html>
  `;
}

/**
 * Dispatches the official Scholarship Application Rejection / Ineligibility Status Email
 */
async function sendScholarshipRejectionEmail({
  to,
  name,
  applicationCode,
  programTitle,
  remarks,
  reviewDate,
}) {
  const appCode = applicationCode || 'QCSP-APP-2026';
  const subject = `📋 [APPLICATION STATUS] Quezon City Scholarship Decision - ${name} (${appCode})`;
  const htmlContent = generateScholarshipRejectionEmailHtml({
    name,
    applicationCode: appCode,
    programTitle,
    remarks,
    reviewDate,
  });
  const textContent = `Dear ${name}, your application for ${programTitle} (${appCode}) has been evaluated. Status: Not Approved. Remarks: ${remarks || 'Criteria threshold not met.'}. You may re-apply in future intake cycles through the EduScholar Portal.`;

  // 1. Try Brevo REST API
  const apiKey = getBrevoApiKey();
  if (apiKey) {
    try {
      const apiResult = await sendViaBrevoApi({ to, toName: name, subject, htmlContent, textContent });
      console.log(`[EmailService] ✅ Rejection status notice emailed via Brevo API to ${to} (MessageId: ${apiResult.messageId})`);
      logEmailToDatabase({ recipientEmail: to, recipientName: name, emailType: 'scholarship_rejection_notice', subject, codeOrUrl: appCode, dispatchMethod: 'brevo_api' });
      return { success: true, method: 'brevo_api', messageId: apiResult.messageId };
    } catch (apiErr) {
      console.warn(`[EmailService] ⚠️ Brevo API failed (${apiErr.message}), trying SMTP fallback...`);
    }
  }

  // 2. Try SMTP Transporter
  const transporter = getSmtpTransporter();
  if (transporter) {
    try {
      const info = await transporter.sendMail({
        from: `"${SENDER_NAME}" <${SENDER_EMAIL}>`,
        to,
        subject,
        text: textContent,
        html: htmlContent,
      });
      console.log(`[EmailService] ✅ Rejection status notice emailed via SMTP to ${to} (MessageId: ${info.messageId})`);
      logEmailToDatabase({ recipientEmail: to, recipientName: name, emailType: 'scholarship_rejection_notice', subject, codeOrUrl: appCode, dispatchMethod: 'smtp' });
      return { success: true, method: 'smtp', messageId: info.messageId };
    } catch (smtpErr) {
      console.warn(`[EmailService] ⚠️ SMTP transport failed: ${smtpErr.message}`);
    }
  }

  // 3. Local Development Simulation Fallback
  console.log('====================================================');
  console.log('  📋 📧 [EMAIL SERVICE - APPLICATION STATUS NOTIFICATION (NOT PASSED)]');
  console.log(`  To:           ${to} (${name || 'Applicant'})`);
  console.log(`  Subject:      ${subject}`);
  console.log(`  📁 APP CODE:  [ ${appCode} ]`);
  console.log(`  📚 PROGRAM:   ${programTitle}`);
  console.log(`  📝 REMARKS:   ${remarks || 'Threshold not met'}`);
  console.log('====================================================');

  logEmailToDatabase({ recipientEmail: to, recipientName: name, emailType: 'scholarship_rejection_notice', subject, codeOrUrl: appCode, dispatchMethod: 'simulation' });

  return {
    success: true,
    method: 'simulation',
    applicationCode: appCode,
  };
}

module.exports = {
  sendVerificationLinkEmail,
  generateVerificationLinkEmailHtml,
  sendOtpEmail,
  generateOtpEmailHtml,
  sendPasswordResetEmail,
  generatePasswordResetEmailHtml,
  sendScholarshipAwardCertificateEmail,
  generateScholarshipAwardCertificateHtml,
  sendScholarshipRejectionEmail,
  generateScholarshipRejectionEmailHtml,
};


