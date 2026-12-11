// Personal Security Health Score service
// Calculates a security health score (0-100) based on credential and reminder metadata

import { reminderService } from './reminders.js';
import { oneclaw } from './oneclaw.js';

export const HEALTH_CLASSIFICATIONS = [
  { min: 90, max: 100, label: 'Excellent', emoji: '🟢' },
  { min: 75, max: 89, label: 'Good', emoji: '🟡' },
  { min: 60, max: 74, label: 'Needs Attention', emoji: '🟠' },
  { min: 40, max: 59, label: 'At Risk', emoji: '🔴' },
  { min: 0, max: 39, label: 'Critical', emoji: '🚨' },
];

export const DATA_SUFFICIENCY = {
  SUFFICIENT: 'sufficient',
  INSUFFICIENT: 'insufficient',
  NO_CREDENTIALS: 'no_credentials',
};

export class HealthService {
  /**
   * Calculate the personal security health score for a user
   */
  async calculateHealthScore(userId) {
    // Get all reminders for the user
    const reminders = await reminderService.getReminders(userId);
    
    // Get vault credentials
    let secrets = [];
    try {
      secrets = await oneclaw.listSecrets();
    } catch {
      // If 1Claw unavailable, continue with empty secrets
      secrets = [];
    }
    
    // Filter credentials that have vaultping prefix
    const vaultCredentials = secrets.filter(s => 
      s.path.startsWith('vaultping/')
    );
    
    const now = new Date();
    let score = 100;
    const issues = [];
    const recommendations = [];
    const scoringBreakdown = [];
    
    // ===== DATA SUFFICIENCY CHECK =====
    
    let dataSufficiency = DATA_SUFFICIENCY.SUFFICIENT;
    
    if (vaultCredentials.length === 0) {
      dataSufficiency = DATA_SUFFICIENCY.NO_CREDENTIALS;
      issues.push('No credentials stored in vault');
      recommendations.push('Add credentials to vault using /add');
      scoringBreakdown.push({ factor: 'No credentials', impact: 0, details: 'Cannot evaluate rotation hygiene without credentials' });
    }
    
    // ===== CREDENTIAL-BASED CHECKS =====
    
    // Track credentials with active reminders
    const credentialsWithActiveReminders = new Set(
      reminders
        .filter(r => r.status === 'active')
        .map(r => r.credentialName)
    );
    
    // Credentials without rotation reminders (informational only, no penalty)
    const credentialsWithoutReminders = vaultCredentials.filter(
      s => !credentialsWithActiveReminders.has(s.path.split('/').pop() || s.path)
    );
    
    if (credentialsWithoutReminders.length > 0) {
      issues.push(`${credentialsWithoutReminders.length} credential(s) have no rotation reminder configured`);
      recommendations.push('Consider adding rotation reminders with /remind for important credentials');
      scoringBreakdown.push({ 
        factor: 'Credentials without reminders', 
        impact: 0, 
        details: `${credentialsWithoutReminders.length} of ${vaultCredentials.length} credentials lack rotation reminders (informational)` 
      });
    }
    
    // ===== REMINDER-BASED CHECKS =====
    
    const activeReminders = reminders.filter(r => r.status === 'active');
    
    // Overdue reminders: active, not snoozed past now, due date <= now
    const overdueReminders = activeReminders.filter(r => {
      if (r.snoozedUntil && new Date(r.snoozedUntil) > now) return false;
      return new Date(r.dueDate) <= now;
    });
    
    // Upcoming reminders: active, not overdue, due within 7 days
    const upcomingReminders = activeReminders.filter(r => {
      if (r.snoozedUntil && new Date(r.snoozedUntil) > now) return false;
      const dueDate = new Date(r.dueDate);
      const weekLater = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
      return dueDate > now && dueDate <= weekLater;
    });
    
    // Snoozed reminders: check if actually overdue based on snoozedUntil date
    const snoozedReminders = reminders.filter(r => r.status === 'snoozed');
    const snoozedOverdue = snoozedReminders.filter(r => 
      r.snoozedUntil && new Date(r.snoozedUntil) <= now
    );
    const snoozedFuture = snoozedReminders.filter(r => 
      r.snoozedUntil && new Date(r.snoozedUntil) > now
    );
    
    // Cancelled and completed reminders are not penalized (excluded by status filters above)
    const cancelledReminders = reminders.filter(r => r.status === 'cancelled');
    const completedReminders = reminders.filter(r => r.status === 'completed');
    
    // ---- SCORING ----
    // Base score starts at 100, only deductions for verified hygiene issues
    
    // Overdue reminders: -15 each, max -40
    if (overdueReminders.length > 0) {
      const penalty = Math.min(overdueReminders.length * 15, 40);
      score -= penalty;
      issues.push(`${overdueReminders.length} overdue rotation reminder(s)`);
      recommendations.push('Rotate overdue credentials and mark as completed');
      scoringBreakdown.push({ 
        factor: 'Overdue reminders', 
        impact: -penalty, 
        details: `${overdueReminders.length} active reminder(s) past due date` 
      });
    }
    
    // Snoozed but now overdue (snoozedUntil has passed): -10 each, max -30
    if (snoozedOverdue.length > 0) {
      const penalty = Math.min(snoozedOverdue.length * 10, 30);
      score -= penalty;
      issues.push(`${snoozedOverdue.length} snoozed reminder(s) now overdue`);
      recommendations.push('Address snoozed reminders that have passed their snooze period');
      scoringBreakdown.push({ 
        factor: 'Snoozed reminders overdue', 
        impact: -penalty, 
        details: `${snoozedOverdue.length} snoozed reminder(s) past their snooze date` 
      });
    }
    
    // Upcoming reminders (due within 7 days): -3 each, max -12
    if (upcomingReminders.length > 0) {
      const penalty = Math.min(upcomingReminders.length * 3, 12);
      score -= penalty;
      issues.push(`${upcomingReminders.length} reminder(s) due within 7 days`);
      recommendations.push('Plan rotation for upcoming credentials');
      scoringBreakdown.push({ 
        factor: 'Upcoming reminders', 
        impact: -penalty, 
        details: `${upcomingReminders.length} active reminder(s) due within 7 days` 
      });
    }
    
    // Snoozed future reminders: -2 each, max -8 (informational, deferred action)
    if (snoozedFuture.length > 0) {
      const penalty = Math.min(snoozedFuture.length * 2, 8);
      score -= penalty;
      scoringBreakdown.push({ 
        factor: 'Snoozed reminders (future)', 
        impact: -penalty, 
        details: `${snoozedFuture.length} reminder(s) snoozed to a future date` 
      });
    }
    
    // Clamp score to 0-100
    score = Math.max(0, Math.min(100, Math.round(score)));
    
    // Get classification
    const classification = HEALTH_CLASSIFICATIONS.find(
      c => score >= c.min && score <= c.max
    ) || HEALTH_CLASSIFICATIONS[HEALTH_CLASSIFICATIONS.length - 1];
    
    // Build detailed breakdown
    const breakdown = {
      score,
      classification: classification.label,
      emoji: classification.emoji,
      dataSufficiency,
      totalCredentials: vaultCredentials.length,
      totalReminders: reminders.length,
      activeReminders: activeReminders.length,
      overdueReminders: overdueReminders.length,
      upcomingReminders: upcomingReminders.length,
      snoozedReminders: snoozedReminders.length,
      snoozedOverdue: snoozedOverdue.length,
      snoozedFuture: snoozedFuture.length,
      cancelledReminders: cancelledReminders.length,
      completedReminders: completedReminders.length,
      credentialsWithoutReminders: credentialsWithoutReminders.length,
      issues,
      recommendations,
      scoringBreakdown,
    };
    
    return breakdown;
  }
  
  /**
   * Get a compact health summary for dashboard
   */
  async getHealthSummary(userId) {
    const health = await this.calculateHealthScore(userId);
    
    return {
      score: health.score,
      classification: health.classification,
      emoji: health.emoji,
      dataSufficiency: health.dataSufficiency,
      overdueCount: health.overdueReminders,
      upcomingCount: health.upcomingReminders,
      snoozedOverdueCount: health.snoozedOverdue,
      totalCredentials: health.totalCredentials,
      activeReminders: health.activeReminders,
    };
  }
  
  /**
   * Format health score for display
   */
  formatHealthScore(health) {
    const lines = [
      `${health.emoji} *Security Health Score: ${health.score}/100* (${health.classification})`,
      '',
    ];
    
    // Show insufficient data message only if no actionable issues to report
    // Actionable issues are those with scoring impact (penalties)
    const hasActionableIssues = health.scoringBreakdown.some(b => b.impact !== 0);
    
    if (health.dataSufficiency === DATA_SUFFICIENCY.NO_CREDENTIALS && !hasActionableIssues) {
      lines.push(`⚠️ *Insufficient Data*: No credentials in vault to evaluate rotation hygiene.`);
      lines.push('');
      lines.push(`*Recommendation:* Add credentials using /add`);
      return lines.join('\n');
    }
    
    if (health.dataSufficiency === DATA_SUFFICIENCY.INSUFFICIENT && !hasActionableIssues) {
      lines.push(`⚠️ *Insufficient Data*: Unable to fully evaluate.`);
      lines.push('');
    }
    
    if (health.issues.length > 0) {
      lines.push(`⚠️ *Issues Detected:*`);
      health.issues.forEach(issue => {
        lines.push(`  • ${issue}`);
      });
      lines.push('');
    }
    
    if (health.recommendations.length > 0) {
      lines.push(`💡 *Recommended Actions:*`);
      health.recommendations.forEach(rec => {
        lines.push(`  • ${rec}`);
      });
      lines.push('');
    }
    
    lines.push(`📊 *Scoring Breakdown:*`);
    if (health.scoringBreakdown.length > 0) {
      health.scoringBreakdown.forEach(b => {
        const sign = b.impact < 0 ? '' : '+';
        lines.push(`  ${sign}${b.impact}: ${b.factor} — ${b.details}`);
      });
    } else {
      lines.push(`  No scoring factors applied`);
    }
    lines.push('');
    
    lines.push(`📋 *Summary:*`);
    lines.push(`  Credentials evaluated: ${health.totalCredentials}`);
    lines.push(`  Credentials without reminders: ${health.credentialsWithoutReminders}`);
    lines.push(`  Active reminders: ${health.activeReminders}`);
    lines.push(`  Overdue: ${health.overdueReminders}`);
    lines.push(`  Due this week: ${health.upcomingReminders}`);
    lines.push(`  Snoozed (overdue): ${health.snoozedOverdue}`);
    lines.push(`  Snoozed (future): ${health.snoozedFuture}`);
    lines.push(`  Cancelled: ${health.cancelledReminders}`);
    lines.push(`  Completed: ${health.completedReminders}`);
    
    return lines.join('\n');
  }
  
  /**
   * Format compact health summary for dashboard
   */
  formatHealthSummary(summary) {
    // Check if there are any issues to report (from the full health calculation)
    // We need to recalculate or pass more info. For now, check if any counts > 0
    const hasIssues = summary.overdueCount > 0 || summary.snoozedOverdueCount > 0 || summary.upcomingCount > 0;
    
    if (summary.dataSufficiency === DATA_SUFFICIENCY.NO_CREDENTIALS && !hasIssues) {
      return `⚪ *Health: No credentials to evaluate*`;
    }
    
    let statusEmoji = summary.emoji;
    let statusText = `${summary.score}/100 (${summary.classification})`;
    
    let details = `${statusEmoji} *Health: ${statusText}*`;
    
    if (summary.overdueCount > 0) {
      details += `\n🔴 ${summary.overdueCount} overdue`;
    }
    if (summary.snoozedOverdueCount > 0) {
      details += `\n🔴 ${summary.snoozedOverdueCount} snoozed overdue`;
    }
    if (summary.upcomingCount > 0) {
      details += `\n🟡 ${summary.upcomingCount} due this week`;
    }
    
    return details;
  }
}

export const healthService = new HealthService();