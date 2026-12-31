import emailjs from '@emailjs/nodejs';
import nodemailer from 'nodemailer';
import { env, serviceStatus } from '../config/env.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidEmail(email) {
  return EMAIL_PATTERN.test(String(email || '').trim());
}

function getClientBaseUrl() {
  return env.clientOrigins[0] || 'http://localhost:5173';
}

function createSmtpTransporter() {
  if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASSWORD || !env.EMAIL_FROM_ADDRESS) {
    return null;
  }
  return nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD },
  });
}

function wrapProofLoopHtml({ title, bodyHtml }) {
  return `<!doctype html>
<html lang="en">
  <head><meta charset="UTF-8" /><title>${title}</title></head>
  <body style="margin:0;padding:0;background:#F8FAF9;font-family:Inter,Segoe UI,Arial,sans-serif;color:#1E293B;">
    <table width="100%" cellpadding="0" cellspacing="0" style="padding:28px 16px;">
      <tr><td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#FFFFFF;border:1px solid #E2E8E5;border-radius:12px;overflow:hidden;">
          <tr><td style="background:#166534;padding:20px 28px;color:#FFFFFF;">
            <h1 style="margin:0;font-size:20px;">ProofLoop</h1>
            <p style="margin:4px 0 0;font-size:12px;color:#DCFCE7;">Evidence-First Field Task Copilot</p>
          </td></tr>
          <tr><td style="padding:24px 28px;font-size:14px;line-height:1.6;">${bodyHtml}</td></tr>
          <tr><td style="padding:16px 28px;background:#F8FAF9;border-top:1px solid #E2E8E5;font-size:12px;color:#64748B;">
            ${env.EMAILJS_FROM_NAME || env.EMAIL_FROM_NAME || 'ProofLoop'} · Automated transactional notification
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;
}

/**
 * Core backend dispatcher:
 * - Prefers official @emailjs/nodejs SDK using backend-only PUBLIC_KEY + PRIVATE_KEY.
 * - Falls back to Nodemailer SMTP only if EmailJS is not configured and SMTP is set.
 * - Never logs private keys, invitation tokens, or verification codes.
 */
async function dispatchEmail({ to, subject, templateId, templateParams, html, text, replyTo }) {
  const recipientEmail = String(to || '').trim();
  if (!recipientEmail || !isValidEmail(recipientEmail)) {
    return {
      status: 'failed',
      provider: null,
      error: 'Invalid recipient email address',
    };
  }

  // 1. Primary: EmailJS Node.js SDK
  if (serviceStatus.emailjsConfigured) {
    const resolvedTemplateId = templateId || env.EMAILJS_TEMPLATE_ID;
    try {
      const response = await emailjs.send(
        env.EMAILJS_SERVICE_ID,
        resolvedTemplateId,
        {
          ...templateParams,
          // Always enforce validated recipient email (never overwritten by undefined/empty templateParams)
          email: recipientEmail,
          to_email: recipientEmail,
          user_email: recipientEmail,
          from_name: env.EMAILJS_FROM_NAME || 'ProofLoop',
          subject,
          reply_to: replyTo || env.EMAIL_REPLY_TO || '',
        },
        {
          publicKey: env.EMAILJS_PUBLIC_KEY,
          privateKey: env.EMAILJS_PRIVATE_KEY,
        }
      );

      return {
        status: 'sent',
        provider: 'emailjs',
        statusCode: response?.status ?? 200,
        text: response?.text ?? 'OK',
      };
    } catch (error) {
      const safeError = error?.text || error?.message || 'EmailJS delivery failed';
      console.error(`[emailjs] Delivery failed (template=${resolvedTemplateId}):`, safeError);
      return {
        status: 'failed',
        provider: 'emailjs',
        error: safeError,
      };
    }
  }

  // 2. Optional fallback: SMTP via Nodemailer
  const transporter = createSmtpTransporter();
  if (transporter) {
    try {
      const info = await transporter.sendMail({
        from: `"${env.EMAIL_FROM_NAME}" <${env.EMAIL_FROM_ADDRESS}>`,
        to,
        replyTo: replyTo || env.EMAIL_REPLY_TO || undefined,
        subject,
        text,
        html,
      });
      return {
        status: 'sent',
        provider: 'smtp',
        messageId: info.messageId,
      };
    } catch (error) {
      console.error('[smtp] Delivery failed:', error.message);
      return {
        status: 'failed',
        provider: 'smtp',
        error: error.message,
      };
    }
  }

  return {
    status: 'not_configured',
    provider: null,
    message: 'EmailJS credentials are not configured in Backend/.env.',
  };
}

export const emailService = {
  isConfigured() {
    return serviceStatus.emailConfigured;
  },

  /**
   * 1. Technician Invitation Email
   */
  async sendTechnicianInvitation({
    name,
    email,
    token,
    expiresAt,
    skills = [],
    invitedByName = 'ProofLoop Administration Team',
    replyTo,
  }) {
    const activateUrl = `${getClientBaseUrl()}/register?role=technician&token=${encodeURIComponent(token)}`;
    const expiryText = expiresAt ? new Date(expiresAt).toUTCString() : '48 hours';
    const skillsLabel = skills.length > 0 ? skills.join(', ') : 'General Field Services';
    const subject = "You're invited to join ProofLoop as a Technician";

    // Validate mandatory template variables before sending
    const requiredParams = {
      technician_name: String(name || '').trim(),
      technician_email: String(email || '').trim(),
      invitation_code: String(token || '').trim(),
      activation_link: activateUrl,
      expiry_date: expiryText,
      admin_name: String(invitedByName || 'ProofLoop Administration Team').trim(),
    };
    const missing = Object.entries(requiredParams)
      .filter(([, val]) => !val)
      .map(([key]) => key);
    if (missing.length > 0) {
      return {
        status: 'failed',
        provider: 'emailjs',
        error: `Missing mandatory EmailJS template variables: ${missing.join(', ')}`,
      };
    }

    return dispatchEmail({
      to: requiredParams.technician_email,
      replyTo,
      subject,
      templateId: env.EMAILJS_TEMPLATE_ID,
      templateParams: {
        email_type: 'technician_invitation',
        // Exact required EmailJS template variables
        ...requiredParams,
        // Backward-compatible aliases so existing templates keep working
        to_name: requiredParams.technician_name,
        to_email: requiredParams.technician_email,
        email: requiredParams.technician_email,
        user_email: requiredParams.technician_email,
        invited_by: requiredParams.admin_name,
        expires_at: requiredParams.expiry_date,
        role: 'Technician',
        specialization: skillsLabel,
        message: `Hello ${requiredParams.technician_name},\n\nYou have been invited to join ProofLoop as a technician.\n\nYour invitation code: ${requiredParams.invitation_code}\n\nComplete your registration using:\n${requiredParams.activation_link}\n\nInvitation expiry:\n${requiredParams.expiry_date}\n\nInvited by:\n${requiredParams.admin_name}`,
      },
      text: `Hello ${requiredParams.technician_name},\n\nYou have been invited to join ProofLoop as a technician.\n\nYour invitation code: ${requiredParams.invitation_code}\n\nComplete your registration using:\n${requiredParams.activation_link}\n\nInvitation expiry:\n${requiredParams.expiry_date}\n\nInvited by:\n${requiredParams.admin_name}\n`,
      html: wrapProofLoopHtml({
        title: subject,
        bodyHtml: `
          <h2 style="margin:0 0 12px;font-size:18px;">Hello ${requiredParams.technician_name},</h2>
          <p>You have been invited to join <strong>ProofLoop</strong> as a technician by <strong>${requiredParams.admin_name}</strong>.</p>
          <p><strong>Role:</strong> Technician<br/><strong>Specializations:</strong> ${skillsLabel}<br/><strong>Invitation expiry:</strong> ${requiredParams.expiry_date}</p>
          <p style="margin:20px 0;">
            <a href="${requiredParams.activation_link}" style="display:inline-block;background:#166534;color:#FFFFFF;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:8px;">Activate My Technician Account</a>
          </p>
          <p style="font-size:12px;color:#64748B;">Your invitation code: <code>${requiredParams.invitation_code}</code></p>
        `,
      }),
    });
  },

  /**
   * 2. Customer Email Verification
   */
  async sendCustomerVerification({ name, email, token, expiresAt }) {
    const verifyUrl = `${getClientBaseUrl()}/verify-email?token=${encodeURIComponent(token)}`;
    const expiryText = expiresAt ? new Date(expiresAt).toUTCString() : '24 hours';
    const subject = 'Verify Your ProofLoop Account';

    return dispatchEmail({
      to: email,
      subject,
      templateId: env.EMAILJS_VERIFICATION_TEMPLATE_ID || env.EMAILJS_TEMPLATE_ID,
      templateParams: {
        email_type: 'customer_verification',
        to_name: name,
        verification_link: verifyUrl,
        activation_link: verifyUrl,
        verification_code: token,
        invitation_code: token,
        expires_at: expiryText,
        message: `Welcome to ProofLoop, ${name}. Verify your email address before ${expiryText}.`,
      },
      text: `Hello ${name},\n\nVerify your ProofLoop email: ${verifyUrl}\nCode: ${token}\nExpires: ${expiryText}\n`,
      html: wrapProofLoopHtml({
        title: subject,
        bodyHtml: `
          <h2 style="margin:0 0 12px;font-size:18px;">Welcome to ProofLoop, ${name}</h2>
          <p>Verify your email address to activate full customer portal access.</p>
          <p style="margin:20px 0;">
            <a href="${verifyUrl}" style="display:inline-block;background:#166534;color:#FFFFFF;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:8px;">Verify Email Address</a>
          </p>
          <p style="font-size:12px;color:#64748B;">Expires: ${expiryText}</p>
        `,
      }),
    });
  },

  /**
   * 3. Password Reset Email
   */
  async sendPasswordReset({ name, email, token, expiresAt }) {
    const resetUrl = `${getClientBaseUrl()}/reset-password?token=${encodeURIComponent(token)}`;
    const expiryText = expiresAt ? new Date(expiresAt).toUTCString() : '30 minutes';
    const subject = 'Reset Your ProofLoop Password';

    return dispatchEmail({
      to: email,
      subject,
      templateId: env.EMAILJS_TEMPLATE_ID,
      templateParams: {
        email_type: 'password_reset',
        to_name: name || email,
        reset_link: resetUrl,
        activation_link: resetUrl,
        reset_code: token,
        expires_at: expiryText,
        message: `Use this link to reset your ProofLoop password before ${expiryText}.`,
      },
      text: `Reset your ProofLoop password: ${resetUrl}\nCode: ${token}\nExpires: ${expiryText}\n`,
      html: wrapProofLoopHtml({
        title: subject,
        bodyHtml: `
          <h2 style="margin:0 0 12px;font-size:18px;">Password Reset Request</h2>
          <p>Click below to set a new password. This link expires at ${expiryText}.</p>
          <p style="margin:20px 0;">
            <a href="${resetUrl}" style="display:inline-block;background:#166534;color:#FFFFFF;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:8px;">Reset Password</a>
          </p>
        `,
      }),
    });
  },

  /**
   * 4. Service Request Confirmation Email (to Customer)
   */
  async sendServiceRequestConfirmation({ name, email, requestNumber, serviceTitle, categoryName, scheduledDate }) {
    const subject = `ProofLoop Request Confirmed – ${requestNumber}`;
    return dispatchEmail({
      to: email,
      subject,
      templateId: env.EMAILJS_TEMPLATE_ID,
      templateParams: {
        email_type: 'service_request_confirmation',
        to_name: name,
        request_number: requestNumber,
        service_title: serviceTitle,
        category_name: categoryName,
        scheduled_date: scheduledDate || 'Pending scheduling',
        message: `Your service request ${requestNumber} (${serviceTitle}) has been received and is pending assignment.`,
      },
      text: `Hello ${name},\n\nYour service request ${requestNumber} (${serviceTitle} - ${categoryName}) is confirmed and pending technician assignment.\n`,
      html: wrapProofLoopHtml({
        title: subject,
        bodyHtml: `
          <h2 style="margin:0 0 12px;font-size:18px;">Service Request Received</h2>
          <p>Hello ${name}, your request <strong>${requestNumber}</strong> for <strong>${serviceTitle}</strong> (${categoryName}) is now <strong>Pending</strong> assignment.</p>
        `,
      }),
    });
  },

  /**
   * 5. Technician Assignment Notification
   */
  async sendTechnicianAssignment({ technicianName, technicianEmail, requestNumber, serviceTitle, customerName, city }) {
    const subject = `New Job Assigned – ${requestNumber}`;
    return dispatchEmail({
      to: technicianEmail,
      subject,
      templateId: env.EMAILJS_TEMPLATE_ID,
      templateParams: {
        email_type: 'technician_assignment',
        to_name: technicianName,
        request_number: requestNumber,
        service_title: serviceTitle,
        customer_name: customerName || '',
        city: city || '',
        message: `You have been assigned job ${requestNumber}: ${serviceTitle}.`,
      },
      text: `Hello ${technicianName},\n\nYou have been assigned job ${requestNumber}: ${serviceTitle}.\nCustomer: ${customerName || 'See console'} (${city || ''})\n`,
      html: wrapProofLoopHtml({
        title: subject,
        bodyHtml: `
          <h2 style="margin:0 0 12px;font-size:18px;">New Job Assigned</h2>
          <p>Hello ${technicianName}, you have been assigned <strong>${requestNumber}</strong>: <strong>${serviceTitle}</strong>.</p>
        `,
      }),
    });
  },

  /**
   * 6. Service Report Notification (to Customer once approved)
   */
  async sendServiceReportNotification({ name, email, reportNumber, requestNumber, totalCost, finalStatus }) {
    const subject = `Your ProofLoop Service Report is Ready – ${reportNumber}`;
    return dispatchEmail({
      to: email,
      subject,
      templateId: env.EMAILJS_TEMPLATE_ID,
      templateParams: {
        email_type: 'service_report_notification',
        to_name: name,
        report_number: reportNumber,
        request_number: requestNumber,
        total_cost: String(totalCost ?? ''),
        final_status: finalStatus || 'resolved',
        message: `Your approved service report ${reportNumber} for request ${requestNumber} is now available in the Customer Portal.`,
      },
      text: `Hello ${name},\n\nYour approved report ${reportNumber} for request ${requestNumber} is ready in the ProofLoop Customer Portal.\n`,
      html: wrapProofLoopHtml({
        title: subject,
        bodyHtml: `
          <h2 style="margin:0 0 12px;font-size:18px;">Service Report Approved</h2>
          <p>Hello ${name}, your report <strong>${reportNumber}</strong> for request <strong>${requestNumber}</strong> is now ready to view and download in your ProofLoop Customer Portal.</p>
        `,
      }),
    });
  },

  /**
   * 7. Technician Application Approval Email
   */
  async sendTechnicianApplicationApproval({ name, email }) {
    const loginUrl = `${getClientBaseUrl()}/login`;
    const subject = 'ProofLoop Technician Application Approved';
    return dispatchEmail({
      to: email,
      subject,
      templateId: env.EMAILJS_TEMPLATE_ID,
      templateParams: {
        email_type: 'technician_application_approved',
        to_name: name,
        role: 'Technician',
        activation_link: loginUrl,
        message: `Congratulations ${name}! Your ProofLoop technician application has been approved. You can now sign in to the Technician Console.`,
      },
      text: `Hello ${name},\n\nYour ProofLoop technician application has been approved. Sign in here: ${loginUrl}\n`,
      html: wrapProofLoopHtml({
        title: subject,
        bodyHtml: `<h2 style="margin:0 0 12px;font-size:18px;">Application Approved</h2><p>Hello ${name}, your ProofLoop technician application has been approved. You can now sign in to access the Technician Console.</p><p style="margin:20px 0;"><a href="${loginUrl}" style="display:inline-block;background:#166534;color:#FFFFFF;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:8px;">Sign In to ProofLoop</a></p>`,
      }),
    });
  },

  /**
   * 8. Technician Application Rejection Email
   */
  async sendTechnicianApplicationRejection({ name, email, reason }) {
    const subject = 'ProofLoop Technician Application Update';
    return dispatchEmail({
      to: email,
      subject,
      templateId: env.EMAILJS_TEMPLATE_ID,
      templateParams: {
        email_type: 'technician_application_rejected',
        to_name: name,
        role: 'Technician',
        rejection_reason: reason,
        message: `Thank you for applying to ProofLoop. Your application was not approved at this time. Reason: ${reason}`,
      },
      text: `Hello ${name},\n\nThank you for applying to ProofLoop. Your application could not be approved at this time.\nReason: ${reason}\n`,
      html: wrapProofLoopHtml({
        title: subject,
        bodyHtml: `<h2 style="margin:0 0 12px;font-size:18px;">Application Update</h2><p>Hello ${name}, thank you for applying to ProofLoop. Your technician application was not approved at this time.</p><p><strong>Reason:</strong> ${reason}</p>`,
      }),
    });
  },

  // Backward-compatible aliases used by existing callers
  sendTechnicianInvitationEmail(args) {
    return this.sendTechnicianInvitation(args);
  },
  sendCustomerVerificationEmail(args) {
    return this.sendCustomerVerification(args);
  },
  sendAdminInvitationEmail({ name, email, token, expiresAt, invitedByName = 'ProofLoop Administrator' }) {
    const activateUrl = `${getClientBaseUrl()}/register?role=technician&token=${encodeURIComponent(token)}`;
    const expiryText = expiresAt ? new Date(expiresAt).toUTCString() : '72 hours';
    return dispatchEmail({
      to: email,
      subject: 'ProofLoop Administrator Account Invitation',
      templateId: env.EMAILJS_TEMPLATE_ID,
      templateParams: {
        email_type: 'admin_invitation',
        to_name: name,
        role: 'Administrator',
        invited_by: invitedByName,
        invitation_code: token,
        activation_link: activateUrl,
        expires_at: expiryText,
      },
      text: `Hello ${name},\n\nActivate your ProofLoop Administrator account: ${activateUrl}\nCode: ${token}\nExpires: ${expiryText}\n`,
      html: wrapProofLoopHtml({
        title: 'Administrator Invitation',
        bodyHtml: `<p>Hello ${name}, ${invitedByName} invited you to ProofLoop as an Administrator.</p><p><a href="${activateUrl}">Activate Account</a></p>`,
      }),
    });
  },
};
