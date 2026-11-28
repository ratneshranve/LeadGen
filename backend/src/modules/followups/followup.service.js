const FollowUp = require("../../models/FollowUp.model");
const Lead = require("../../models/Lead.model");
const ApiError = require("../../utils/apiError");
const { FollowUpQueryBuilder } = require("../../utils/queryBuilder");
const activityService = require("../activity/activity.service");
const notificationService = require("../notifications/notification.service");
const { leadEvents, LEAD_EVENTS } = require("../../events/leadEvents");

// Fields a salesperson may change on their own follow-up via PATCH /followups/:id.
// Status changes go through /complete and /cancel so they're audited and sync the lead.
const REP_EDITABLE_FIELDS = ["type", "scheduledAt", "notes"];

const isRep = (user) => user && user.role === "salesperson";

// Keeps Lead.nextFollowUpDate pointing at the earliest still-pending follow-up, so lead
// lists/pipeline cards never show a date for a follow-up that was completed or cancelled.
async function syncLeadNextFollowUp(leadId) {
  const next = await FollowUp.findOne({ leadId, status: "Pending", isDeleted: false })
    .sort("scheduledAt")
    .select("scheduledAt");
  await Lead.updateOne({ _id: leadId }, { nextFollowUpDate: next ? next.scheduledAt : null });
}

class FollowUpService {
  async createFollowUp(followUpData, user) {
    const lead = await Lead.findById(followUpData.leadId);
    if (!lead) {
      throw new ApiError(404, "Associated lead not found.");
    }

    const scheduledDate = new Date(followUpData.scheduledAt);
    if (isNaN(scheduledDate.getTime())) {
      throw new ApiError(400, "Invalid scheduled date/time format.");
    }

    if (isRep(user)) {
      const ownsLead =
        (lead.assignedTo && lead.assignedTo.toString() === user._id.toString()) ||
        (lead.createdBy && lead.createdBy.toString() === user._id.toString());
      if (!ownsLead) {
        throw new ApiError(403, "You can only schedule follow-ups for your own leads.");
      }
    }

    // A salesperson always schedules for themselves; admins/managers may target any rep.
    const assignedToUser = isRep(user) ? user._id : followUpData.assignedTo || lead.assignedTo || user._id;

    const followUp = await FollowUp.create({
      leadId: lead._id,
      type: followUpData.type,
      notes: followUpData.notes || "",
      assignedTo: assignedToUser,
      scheduledAt: scheduledDate,
      status: "Pending",
    });

    if (lead.status === "New" || lead.status === "Contacted") {
      lead.status = "Follow-up";
      await lead.save();
    }
    await syncLeadNextFollowUp(lead._id);

    // 1. Audit Log Activity
    await activityService.logActivity({
      leadId: lead._id,
      userId: user._id,
      userRole: user.role,
      actionType: "FOLLOWUP_CREATED",
      entityType: "followup",
      entityId: followUp._id,
      title: "Follow-up Scheduled",
      description: `Follow-up (${followUp.type}) scheduled for ${scheduledDate.toLocaleString()} by ${user.name}.`,
      newValue: { type: followUp.type, scheduledAt: scheduledDate, status: "Pending" },
      metadata: { followUpId: followUp._id, type: followUp.type, scheduledAt: scheduledDate },
    });

    // 2. Dispatch Notification to assigned salesperson
    if (assignedToUser.toString() !== user._id.toString()) {
      await notificationService.sendNotification({
        recipientId: assignedToUser,
        targetRole: "salesperson",
        type: "FOLLOWUP_REMINDER",
        title: "Follow-up Task Scheduled",
        message: `A follow-up (${followUp.type}) with '${lead.name}' was scheduled for ${scheduledDate.toLocaleString()}.`,
        data: { followUpId: followUp._id, leadId: lead._id },
      });
    }

    return await FollowUp.findById(followUp._id)
      .populate("leadId", "name company phone email customLeadId status")
      .populate("assignedTo", "name email phone avatarUrl");
  }

  async getFollowUps(queryString, user) {
    const scopeFilter = {};
    if (user.role === "salesperson") {
      scopeFilter.assignedTo = user._id;
    }

    const qb = new FollowUpQueryBuilder(FollowUp.find(), queryString);
    const filter = qb.buildFollowUpFilter(scopeFilter);

    qb.modelQuery = FollowUp.find(filter);
    qb.sort().paginate();

    qb.modelQuery
      .populate("leadId", "name company phone email customLeadId status")
      .populate("assignedTo", "name email phone avatarUrl");

    const [followUps, total] = await Promise.all([
      qb.modelQuery,
      FollowUp.countDocuments(filter),
    ]);

    return { followUps, pagination: qb.paginationMeta(total) };
  }

  async getLeadFollowUps(leadId, user) {
    if (user && user.role === "salesperson") {
      const lead = await Lead.findById(leadId);
      if (!lead) {
        throw new ApiError(404, "Lead not found.");
      }
      const isOwner =
        (lead.assignedTo && lead.assignedTo.toString() === user._id.toString()) ||
        (lead.createdBy && lead.createdBy.toString() === user._id.toString());
      if (!isOwner) {
        throw new ApiError(
          403,
          "Access denied. You do not have permission to view follow-ups for this lead."
        );
      }
    }

    return await FollowUp.find({ leadId, isDeleted: false })
      .populate("assignedTo", "name email avatarUrl")
      .sort("-scheduledAt");
  }

  async updateFollowUp(followUpId, updateData, user) {
    const followUp = await FollowUp.findById(followUpId);
    if (!followUp) {
      throw new ApiError(404, "Follow-up not found.");
    }
    if (followUp.status !== "Pending") {
      throw new ApiError(400, `A ${followUp.status.toLowerCase()} follow-up can't be edited.`);
    }

    const changes = {};
    const allowed = isRep(user) ? REP_EDITABLE_FIELDS : [...REP_EDITABLE_FIELDS, "assignedTo"];
    for (const field of allowed) {
      if (updateData[field] !== undefined) changes[field] = updateData[field];
    }

    const previousScheduledAt = followUp.scheduledAt;
    let rescheduled = false;
    if (changes.scheduledAt) {
      const scheduledDate = new Date(changes.scheduledAt);
      if (isNaN(scheduledDate.getTime())) {
        throw new ApiError(400, "Invalid scheduled date/time format.");
      }
      changes.scheduledAt = scheduledDate;
      rescheduled = scheduledDate.getTime() !== previousScheduledAt.getTime();
      if (rescheduled) {
        // New time -> the reminder job should remind/escalate afresh.
        changes.reminderSentAt = null;
        changes.escalatedAt = null;
      }
    }

    const updated = await FollowUp.findByIdAndUpdate(followUpId, changes, {
      new: true,
      runValidators: true,
    })
      .populate("leadId", "name company phone email customLeadId status")
      .populate("assignedTo", "name email phone avatarUrl");

    if (rescheduled) {
      await syncLeadNextFollowUp(followUp.leadId);
      await activityService.logActivity({
        leadId: followUp.leadId,
        userId: user._id,
        userRole: user.role,
        actionType: "FOLLOWUP_UPDATED",
        entityType: "followup",
        entityId: followUp._id,
        title: "Follow-up Rescheduled",
        description: `Follow-up (${updated.type}) moved from ${previousScheduledAt.toLocaleString()} to ${changes.scheduledAt.toLocaleString()} by ${user.name}.`,
        oldValue: { scheduledAt: previousScheduledAt },
        newValue: { scheduledAt: changes.scheduledAt },
        metadata: { followUpId: followUp._id },
      });
    }

    return updated;
  }

  /**
   * Closes a follow-up with what actually happened. Besides the follow-up itself this
   * records the contact on the lead (interaction log -> ML re-score), moves a "New" lead
   * to "Contacted", and re-points the lead's next follow-up date.
   */
  async markAsCompleted(followUpId, { notes, outcome } = {}, user) {
    const followUp = await FollowUp.findById(followUpId);
    if (!followUp) {
      throw new ApiError(404, "Follow-up not found.");
    }
    if (followUp.status !== "Pending") {
      throw new ApiError(400, `This follow-up is already ${followUp.status.toLowerCase()}.`);
    }

    const summary = [outcome, notes && notes.trim()].filter(Boolean).join(" - ");

    followUp.status = "Completed";
    followUp.completedAt = new Date();
    if (summary) {
      // Keep the original agenda and append the result instead of overwriting it.
      followUp.notes = followUp.notes ? `${followUp.notes}\n\nOutcome: ${summary}` : `Outcome: ${summary}`;
    }
    await followUp.save();

    const lead = await Lead.findById(followUp.leadId);
    if (lead) {
      lead.interactions.push({
        channel: followUp.type.toLowerCase(),
        note: summary || `${followUp.type} follow-up completed`,
        source: "followup",
        recordedBy: user._id,
      });
      if (lead.status === "New") lead.status = "Contacted";
      await lead.save();
      await syncLeadNextFollowUp(lead._id);
      leadEvents.emit(LEAD_EVENTS.LEAD_INTERACTION_RECORDED, { leadId: lead._id });
    }

    await activityService.logActivity({
      leadId: followUp.leadId,
      userId: user._id,
      userRole: user.role,
      actionType: "FOLLOWUP_COMPLETED",
      entityType: "followup",
      entityId: followUp._id,
      title: "Follow-up Completed",
      description: `Follow-up (${followUp.type}) marked completed by ${user.name}.${summary ? ` Outcome: "${summary}"` : ""}`,
      oldValue: { status: "Pending" },
      newValue: { status: "Completed", completedAt: followUp.completedAt },
      metadata: { followUpId: followUp._id, type: followUp.type, outcome: outcome || null, notes: notes || null },
    });

    return await FollowUp.findById(followUp._id)
      .populate("leadId", "name company phone email customLeadId status")
      .populate("assignedTo", "name email phone avatarUrl");
  }

  async cancelFollowUp(followUpId, reason, user) {
    const followUp = await FollowUp.findById(followUpId);
    if (!followUp) {
      throw new ApiError(404, "Follow-up not found.");
    }
    if (followUp.status !== "Pending") {
      throw new ApiError(400, `This follow-up is already ${followUp.status.toLowerCase()}.`);
    }

    const previousStatus = followUp.status;
    followUp.status = "Cancelled";
    if (reason && reason.trim()) {
      followUp.notes = followUp.notes ? `${followUp.notes}\n\nCancelled: ${reason.trim()}` : `Cancelled: ${reason.trim()}`;
    }
    await followUp.save();
    await syncLeadNextFollowUp(followUp.leadId);

    await activityService.logActivity({
      leadId: followUp.leadId,
      userId: user._id,
      userRole: user.role,
      actionType: "FOLLOWUP_CANCELLED",
      entityType: "followup",
      entityId: followUp._id,
      title: "Follow-up Cancelled",
      description: `Follow-up (${followUp.type}) cancelled by ${user.name}.${reason && reason.trim() ? ` Reason: "${reason.trim()}"` : ""}`,
      oldValue: { status: previousStatus },
      newValue: { status: "Cancelled" },
    });

    return followUp;
  }

  async deleteFollowUp(followUpId) {
    const followUp = await FollowUp.findById(followUpId);
    if (!followUp) {
      throw new ApiError(404, "Follow-up not found.");
    }
    followUp.isDeleted = true;
    await followUp.save();
    await syncLeadNextFollowUp(followUp.leadId);
    return true;
  }
}

module.exports = new FollowUpService();
