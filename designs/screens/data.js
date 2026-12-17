/* ==========================================================================
   IncidentIQ Mockup — shared mock data
   All screens read from window.IIQ (defined here). This is a static
   front-end mockup only: nothing here is persisted beyond localStorage used
   to remember the demo "role" and simulated live updates per incident.
   ========================================================================== */
(function () {
  "use strict";

  var ORGS = [
    { id: "acme", name: "Acme Corp", slug: "acme-corp", role: "org_admin" },
    { id: "globex", name: "Globex Inc", slug: "globex-inc", role: "viewer" }
  ];

  var MEMBERS = [
    { id: "u1", name: "Priya Nair", email: "priya@acme.io", role: "org_admin", initials: "PN", joined: "Jan 10, 2024", status: "online" },
    { id: "u2", name: "Arjun Mehta", email: "arjun@acme.io", role: "responder", initials: "AM", joined: "Feb 14, 2024", status: "online" },
    { id: "u3", name: "Dana Shah", email: "dana@acme.io", role: "responder", initials: "DS", joined: "Mar 2, 2024", status: "away" },
    { id: "u4", name: "Leo Fontaine", email: "leo@acme.io", role: "responder", initials: "LF", joined: "Apr 19, 2024", status: "offline" },
    { id: "u5", name: "Maya Chen", email: "maya@acme.io", role: "viewer", initials: "MC", joined: "May 30, 2024", status: "online" },
    { id: "u6", name: "Sam Okafor", email: "sam@acme.io", role: "viewer", initials: "SO", joined: "Jun 11, 2024", status: "offline" }
  ];

  var ROLE_LABEL = { org_admin: "Org Admin", responder: "Responder", viewer: "Viewer" };

  var SEV_LABEL = { sev1: "SEV1", sev2: "SEV2", sev3: "SEV3", sev4: "SEV4" };
  var STATUS_LABEL = {
    investigating: "Investigating",
    identified: "Identified",
    monitoring: "Monitoring",
    resolved: "Resolved"
  };
  var STATUS_ORDER = ["investigating", "identified", "monitoring", "resolved"];

  function byId(id) { return MEMBERS.filter(function (m) { return m.id === id; })[0]; }

  var INCIDENTS = [
    {
      id: "INC-1042",
      title: "Checkout 500 errors spiking",
      severity: "sev1",
      status: "investigating",
      component: "payments-api",
      description: "Error rate at 18%, up from 0.2% baseline. Customer checkout flow impacted org-wide. First reported via automated alert from the payments-api error budget monitor.",
      source: "manual",
      commander: "u1",
      responders: ["u1", "u2", "u3"],
      opened: "2026-12-17T09:40:00Z",
      openedRelative: "18 min ago",
      publishedToStatusPage: true,
      timeline: [
        { actor: "u1", type: "declared", time: "09:40:02", body: "Declared incident \"Checkout 500 errors spiking\" on payments-api. Investigating now.", publish: true },
        { actor: "u2", type: "joined", time: "09:41:10", body: "Joined as responder — pulling payments-api error logs now.", publish: false },
        { actor: "u3", type: "joined", time: "09:42:35", body: "Joined as responder — checking payments-db-primary connection pool metrics.", publish: false },
        { actor: "u3", type: "note", time: "09:47:18", body: "Seeing connection pool saturation on payments-db-primary — 98% utilization, climbing.", publish: false },
        { actor: "u1", type: "note", time: "09:52:44", body: "We've identified elevated database load as the likely cause and are rolling back the most recent checkout-service deploy. Updates to follow shortly.", publish: true }
      ],
      tasks: [
        { id: "t1", title: "Roll back checkout-service to previous release", assignee: "u2", status: "in_progress", due: "2026-12-17T10:10:00Z" },
        { id: "t2", title: "Scale payments-db-primary connection pool", assignee: "u3", status: "to_do", due: "2026-12-17T10:20:00Z" },
        { id: "t3", title: "Draft customer-facing status update", assignee: "u1", status: "to_do", due: null },
        { id: "t4", title: "Confirm checkout error rate back to baseline", assignee: "u1", status: "to_do", due: "2026-12-17T10:40:00Z" },
        { id: "t5", title: "Page on-call DBA for a second opinion", assignee: "u3", status: "done", due: null }
      ],
      postmortem: null
    },
    {
      id: "INC-1039",
      title: "Elevated auth latency",
      severity: "sev2",
      status: "identified",
      component: "auth-service",
      description: "p95 login latency at 2.4s, up from a 180ms baseline. Root cause traced to connection pool exhaustion following a traffic spike from a partner integration.",
      source: "api",
      commander: "u2",
      responders: ["u2", "u3"],
      opened: "2026-12-17T09:11:00Z",
      openedRelative: "47 min ago",
      publishedToStatusPage: true,
      timeline: [
        { actor: "u2", type: "declared", time: "09:11:04", body: "Incident created automatically via inbound webhook from latency monitor. Investigating.", publish: true },
        { actor: "u2", type: "joined", time: "09:12:40", body: "Joined as Incident Commander.", publish: false },
        { actor: "u3", type: "joined", time: "09:15:02", body: "Joined as responder.", publish: false },
        { actor: "u2", type: "status", time: "09:28:51", body: "Status changed from Investigating to Identified.", publish: false, statusFrom: "investigating", statusTo: "identified" },
        { actor: "u2", type: "note", time: "09:29:40", body: "Root cause identified: connection pool exhaustion on auth-service caused by a traffic spike from a partner integration. Increasing pool size and adding backpressure.", publish: true }
      ],
      tasks: [
        { id: "t1", title: "Increase auth-service DB connection pool size", assignee: "u2", status: "done", due: null },
        { id: "t2", title: "Add rate limiting for partner integration traffic", assignee: "u3", status: "in_progress", due: "2026-12-17T11:00:00Z" },
        { id: "t3", title: "Notify partner team of traffic spike", assignee: "u2", status: "to_do", due: null }
      ],
      postmortem: null
    },
    {
      id: "INC-1037",
      title: "Cache layer flapping",
      severity: "sev3",
      status: "monitoring",
      component: "redis-cache",
      description: "Intermittent cache eviction storms causing brief latency spikes across multiple services. Root cause: undersized memory allocation on the redis-cache primary node.",
      source: "manual",
      commander: "u3",
      responders: ["u3", "u4"],
      opened: "2026-12-17T07:55:00Z",
      openedRelative: "2h ago",
      publishedToStatusPage: true,
      timeline: [
        { actor: "u3", type: "declared", time: "07:55:12", body: "Declared incident — seeing repeated cache eviction storms on redis-cache every ~10 minutes.", publish: true },
        { actor: "u4", type: "joined", time: "07:58:20", body: "Joined as responder.", publish: false },
        { actor: "u3", type: "status", time: "08:14:02", body: "Status changed from Investigating to Identified.", publish: false, statusFrom: "investigating", statusTo: "identified" },
        { actor: "u4", type: "note", time: "08:15:30", body: "Root cause: redis-cache primary node is undersized for current traffic — memory pressure triggers aggressive eviction. Resizing the node now.", publish: true },
        { actor: "u3", type: "status", time: "08:41:09", body: "Status changed from Identified to Monitoring.", publish: false, statusFrom: "identified", statusTo: "monitoring" },
        { actor: "u3", type: "note", time: "08:41:55", body: "Node resized and redeployed. No eviction storms observed in the last 15 minutes. Continuing to monitor before resolving.", publish: true }
      ],
      tasks: [
        { id: "t1", title: "Resize redis-cache primary node", assignee: "u4", status: "done", due: null },
        { id: "t2", title: "Add memory-pressure alert threshold", assignee: "u3", status: "in_progress", due: "2026-12-17T12:00:00Z" },
        { id: "t3", title: "Monitor eviction rate for 1 hour before resolving", assignee: "u3", status: "to_do", due: "2026-12-17T09:41:00Z" },
        { id: "t4", title: "Document cache sizing guidance for future services", assignee: "u4", status: "to_do", due: null }
      ],
      postmortem: null
    },
    {
      id: "INC-1031",
      title: "Dashboard chart mislabeled",
      severity: "sev4",
      status: "resolved",
      component: "web-frontend",
      description: "Legend text truncated on narrow viewports on the analytics dashboard. Cosmetic only, no customer data or functionality impact.",
      source: "manual",
      commander: "u4",
      responders: ["u4"],
      opened: "2026-12-16T14:02:00Z",
      openedRelative: "yesterday",
      resolvedRelative: "yesterday, 2h duration",
      publishedToStatusPage: false,
      timeline: [
        { actor: "u4", type: "declared", time: "14:02:11", body: "Declared incident — chart legend text is truncated on screens under 480px on the analytics dashboard.", publish: false },
        { actor: "u4", type: "status", time: "14:10:00", body: "Status changed from Investigating to Identified.", publish: false, statusFrom: "investigating", statusTo: "identified" },
        { actor: "u4", type: "note", time: "14:11:20", body: "Root cause: legend CSS uses a fixed width instead of a responsive flex layout. Fix identified, opening a PR.", publish: false },
        { actor: "u4", type: "status", time: "15:20:40", body: "Status changed from Identified to Monitoring.", publish: false, statusFrom: "identified", statusTo: "monitoring" },
        { actor: "u4", type: "note", time: "15:21:05", body: "Fix deployed to production. Verifying across breakpoints.", publish: false },
        { actor: "u4", type: "status", time: "16:04:30", body: "Status changed from Monitoring to Resolved.", publish: false, statusFrom: "monitoring", statusTo: "resolved" },
        { actor: "u4", type: "note", time: "16:04:58", body: "Confirmed fixed across all tested breakpoints. Closing out.", publish: false }
      ],
      tasks: [
        { id: "t1", title: "Fix legend CSS to use responsive flex layout", assignee: "u4", status: "done", due: null },
        { id: "t2", title: "Add a visual regression test for narrow viewports", assignee: "u4", status: "done", due: null }
      ],
      postmortem: {
        summary: "A cosmetic CSS defect caused chart legend text to truncate on viewports narrower than 480px on the analytics dashboard. No data accuracy or functional impact; purely a display issue affecting a small percentage of mobile users.",
        rootCause: "The legend component used a fixed-width CSS rule rather than a responsive flex layout, which did not account for longer label strings on narrow screens introduced by a recent metric rename.",
        impact: "Approximately 4% of dashboard sessions (mobile/narrow-viewport users) saw truncated legend labels for roughly 2 hours. No incorrect data was displayed and no write paths were affected.",
        actionItems: [
          { text: "Add a visual regression test suite covering 320px–480px breakpoints for all chart components.", done: true },
          { text: "Add a lint rule flagging fixed-width CSS on text-containing components in the design system.", done: false },
          { text: "Document the chart legend's responsive behavior in the component library.", done: false }
        ],
        lastEdited: "Leo Fontaine · yesterday, 4:40 PM"
      }
    },
    {
      id: "INC-1028",
      title: "Background job queue backlog",
      severity: "sev3",
      status: "resolved",
      component: "job-worker",
      description: "Job processing queue backed up to 40k pending jobs after a worker deployment reduced available worker capacity.",
      source: "manual",
      commander: "u1",
      responders: ["u1", "u3"],
      opened: "2026-12-14T10:00:00Z",
      openedRelative: "3 days ago",
      resolvedRelative: "3 days ago, 1h duration",
      publishedToStatusPage: true,
      timeline: [
        { actor: "u1", type: "declared", time: "10:00:15", body: "Declared incident — job-worker queue backlog at 40k pending jobs and climbing.", publish: true },
        { actor: "u3", type: "joined", time: "10:03:02", body: "Joined as responder.", publish: false },
        { actor: "u1", type: "status", time: "10:08:40", body: "Status changed from Investigating to Identified.", publish: false, statusFrom: "investigating", statusTo: "identified" },
        { actor: "u3", type: "note", time: "10:09:10", body: "Last deploy reduced worker pod count from 12 to 4 due to a misconfigured autoscaler. Reverting now.", publish: true },
        { actor: "u1", type: "status", time: "10:35:00", body: "Status changed from Identified to Monitoring.", publish: false, statusFrom: "identified", statusTo: "monitoring" },
        { actor: "u1", type: "status", time: "11:02:00", body: "Status changed from Monitoring to Resolved.", publish: false, statusFrom: "monitoring", statusTo: "resolved" },
        { actor: "u1", type: "note", time: "11:02:30", body: "Queue fully drained. Autoscaler config fixed and validated. Closing out.", publish: true }
      ],
      tasks: [
        { id: "t1", title: "Revert autoscaler config change", assignee: "u3", status: "done", due: null },
        { id: "t2", title: "Add alert for queue depth > 5k", assignee: "u1", status: "done", due: null }
      ],
      postmortem: {
        summary: "A misconfigured autoscaler reduced job-worker pod count from 12 to 4 during a routine deploy, causing the background job queue to back up to 40k pending jobs over roughly 30 minutes before detection.",
        rootCause: "An autoscaler min-replica setting was accidentally lowered from 12 to 4 in the same change set as an unrelated config cleanup, and was not caught by review because the two changes were visually far apart in the diff.",
        impact: "Background jobs (emails, report generation, webhook retries) were delayed by up to 35 minutes for affected users. No jobs were lost; all were eventually processed once capacity was restored.",
        actionItems: [
          { text: "Add a dedicated alert on job-worker replica count dropping below a safe floor.", done: true },
          { text: "Require autoscaler config changes to be in their own, separately-reviewed pull request.", done: false },
          { text: "Add a queue-depth alert at 5,000 pending jobs so backlog growth is caught earlier.", done: true }
        ],
        lastEdited: "Priya Nair · 3 days ago"
      }
    },
    {
      id: "INC-1020",
      title: "Intermittent webhook delivery failures",
      severity: "sev2",
      status: "resolved",
      component: "webhook-service",
      description: "Roughly 8% of outbound customer webhooks failed delivery over a 90-minute window due to an upstream DNS resolution issue.",
      source: "api",
      commander: "u2",
      responders: ["u2", "u4"],
      opened: "2026-12-10T08:30:00Z",
      openedRelative: "1 week ago",
      resolvedRelative: "1 week ago, 90m duration",
      publishedToStatusPage: true,
      timeline: [
        { actor: "u2", type: "declared", time: "08:30:05", body: "Incident created automatically via inbound webhook from delivery monitor — 8% failure rate on outbound webhooks.", publish: true },
        { actor: "u4", type: "joined", time: "08:34:12", body: "Joined as responder.", publish: false },
        { actor: "u2", type: "status", time: "08:50:00", body: "Status changed from Investigating to Identified.", publish: false, statusFrom: "investigating", statusTo: "identified" },
        { actor: "u4", type: "note", time: "08:51:00", body: "Traced to intermittent DNS resolution failures for a subset of customer endpoints via our upstream resolver. Failing over to a secondary resolver.", publish: true },
        { actor: "u2", type: "status", time: "09:45:00", body: "Status changed from Identified to Monitoring.", publish: false, statusFrom: "identified", statusTo: "monitoring" },
        { actor: "u2", type: "status", time: "10:00:00", body: "Status changed from Monitoring to Resolved.", publish: false, statusFrom: "monitoring", statusTo: "resolved" },
        { actor: "u2", type: "note", time: "10:00:30", body: "Failure rate back to baseline for 15+ minutes. Failed webhooks have been automatically retried. Closing out.", publish: true }
      ],
      tasks: [
        { id: "t1", title: "Fail over to secondary DNS resolver", assignee: "u4", status: "done", due: null },
        { id: "t2", title: "Re-trigger failed webhook deliveries", assignee: "u2", status: "done", due: null },
        { id: "t3", title: "Add synthetic DNS health check", assignee: "u4", status: "done", due: null }
      ],
      postmortem: {
        summary: "An upstream DNS resolver experienced intermittent resolution failures, causing roughly 8% of outbound customer webhook deliveries to fail over a 90-minute window.",
        rootCause: "Our primary DNS resolver provider had a regional outage affecting a subset of lookups. We had no automatic failover to a secondary resolver configured.",
        impact: "Approximately 1,200 webhook deliveries failed across ~60 customers. All were automatically retried and delivered successfully once resolved; no permanent data loss.",
        actionItems: [
          { text: "Configure automatic failover to a secondary DNS resolver.", done: true },
          { text: "Add a synthetic DNS health check with paging on sustained failure.", done: true },
          { text: "Publish a status-page incident template for webhook delivery issues to speed up future communication.", done: false }
        ],
        lastEdited: "Arjun Mehta · 1 week ago"
      }
    }
  ];

  function getIncident(id) {
    var found = INCIDENTS.filter(function (i) { return i.id === id; })[0];
    return found || INCIDENTS[0];
  }

  window.IIQ = {
    orgs: ORGS,
    members: MEMBERS,
    incidents: INCIDENTS,
    roleLabel: ROLE_LABEL,
    sevLabel: SEV_LABEL,
    statusLabel: STATUS_LABEL,
    statusOrder: STATUS_ORDER,
    memberById: byId,
    getIncident: getIncident
  };
})();
