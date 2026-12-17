/* ==========================================================================
   IncidentIQ Mockup — shared app-shell behavior
   Role switching, org switching, toasts, modal helpers, role-based
   visibility ("hide, don't disable") and the live-update simulation used
   on the incident detail page. Depends on data.js (window.IIQ) and, where
   present on the page, ../design-system/script.js (window.IncidentIQDS).
   ========================================================================== */
(function () {
  "use strict";

  var ROLE_KEY = "iiq-demo-role";
  var ORG_KEY = "iiq-demo-org";

  /* ---------------- Role (demo "view as") ---------------- */
  function getRole() {
    var params = new URLSearchParams(window.location.search);
    var fromUrl = params.get("role");
    if (fromUrl && ["org_admin", "responder", "viewer"].indexOf(fromUrl) !== -1) {
      try { localStorage.setItem(ROLE_KEY, fromUrl); } catch (e) {}
      return fromUrl;
    }
    var stored = null;
    try { stored = localStorage.getItem(ROLE_KEY); } catch (e) {}
    return stored || "org_admin";
  }

  function setRole(role) {
    try { localStorage.setItem(ROLE_KEY, role); } catch (e) {}
    window.location.reload();
  }

  function getOrgId() {
    var stored = null;
    try { stored = localStorage.getItem(ORG_KEY); } catch (e) {}
    return stored || "acme";
  }

  function setOrgId(id) {
    try { localStorage.setItem(ORG_KEY, id); } catch (e) {}
  }

  /* Apply [data-role] visibility: value is a space-separated allow-list,
     e.g. data-role="org_admin responder". Elements without the attribute
     are left alone. "Hide, don't disable" per Roles & Permissions design. */
  function applyRoleVisibility(root) {
    var role = getRole();
    var scope = root || document;
    scope.querySelectorAll("[data-role]").forEach(function (el) {
      var allowed = el.getAttribute("data-role").split(/\s+/);
      el.hidden = allowed.indexOf(role) === -1;
    });
    scope.querySelectorAll("[data-role-not]").forEach(function (el) {
      var denied = el.getAttribute("data-role-not").split(/\s+/);
      el.hidden = denied.indexOf(role) !== -1;
    });
    scope.querySelectorAll("[data-current-role-label]").forEach(function (el) {
      el.textContent = window.IIQ.roleLabel[role];
    });
    scope.querySelectorAll("[data-current-role-badgeclass]").forEach(function (el) {
      el.className = el.className.replace(/badge--(org|responder|viewer)\S*/g, "");
    });
  }

  /* ---------------- Toast (fallback if design-system script.js absent) ---------------- */
  function ensureToastStack() {
    var stack = document.getElementById("toast-stack");
    if (!stack) {
      stack = document.createElement("div");
      stack.className = "toast-stack";
      stack.id = "toast-stack";
      stack.setAttribute("aria-live", "polite");
      document.body.appendChild(stack);
    }
    return stack;
  }

  function showToast(opts) {
    if (window.IncidentIQDS && window.IncidentIQDS.showToast) {
      window.IncidentIQDS.showToast(opts);
      return;
    }
    var stack = ensureToastStack();
    var type = opts.type || "info";
    var toast = document.createElement("div");
    toast.className = "toast toast--" + type;
    toast.innerHTML =
      '<div><p class="toast__title"></p><p class="toast__body"></p></div>' +
      '<button class="toast__close" aria-label="Dismiss">&times;</button>';
    toast.querySelector(".toast__title").textContent = opts.title || "";
    toast.querySelector(".toast__body").textContent = opts.body || "";
    stack.appendChild(toast);
    var t = setTimeout(remove, 4500);
    toast.querySelector(".toast__close").addEventListener("click", remove);
    function remove() {
      clearTimeout(t);
      toast.style.transition = "opacity 150ms ease, transform 150ms ease";
      toast.style.opacity = "0";
      toast.style.transform = "translateX(16px)";
      setTimeout(function () { toast.remove(); }, 150);
    }
  }

  /* ---------------- Generic modal open/close by id ---------------- */
  function openModal(id) {
    var el = document.getElementById(id);
    if (!el) return;
    el.classList.add("is-open");
    document.body.style.overflow = "hidden";
  }
  function closeModal(id) {
    var el = document.getElementById(id);
    if (!el) return;
    el.classList.remove("is-open");
    document.body.style.overflow = "";
  }
  document.addEventListener("click", function (e) {
    var overlay = e.target.closest(".modal-overlay");
    if (overlay && e.target === overlay) closeModal(overlay.id);
    var closer = e.target.closest("[data-close-modal]");
    if (closer) closeModal(closer.getAttribute("data-close-modal"));
    var opener = e.target.closest("[data-open-modal]");
    if (opener) openModal(opener.getAttribute("data-open-modal"));
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      document.querySelectorAll(".modal-overlay.is-open").forEach(function (m) { closeModal(m.id); });
    }
  });

  /* ---------------- Org switcher dropdown ---------------- */
  function wireOrgSwitcher() {
    var switcher = document.querySelector(".org-switcher");
    if (!switcher) return;
    var trigger = switcher.querySelector(".org-switcher__trigger");
    if (trigger) {
      trigger.addEventListener("click", function (e) {
        e.stopPropagation();
        switcher.classList.toggle("is-open");
      });
    }
    switcher.querySelectorAll("[data-select-org]").forEach(function (item) {
      item.addEventListener("click", function () {
        var orgId = item.getAttribute("data-select-org");
        var org = window.IIQ.orgs.filter(function (o) { return o.id === orgId; })[0];
        setOrgId(orgId);
        switcher.classList.remove("is-open");
        showToast({ type: "info", title: "Switched organization", body: "Now viewing " + (org ? org.name : orgId) + ". Role-based UI and live subscriptions have been re-evaluated." });
        setTimeout(function () { window.location.href = "dashboard.html"; }, 650);
      });
    });
    document.addEventListener("click", function () { switcher.classList.remove("is-open"); });
  }

  /* ---------------- Role switcher <select> wiring ---------------- */
  function wireRoleSwitcher() {
    var select = document.getElementById("role-select");
    if (!select) return;
    select.value = getRole();
    select.addEventListener("change", function () {
      setRole(select.value);
    });
  }

  /* ---------------- Relative time (static approximation for mock data) ---------------- */
  function relTime(iso) {
    var diffMs = Date.now() - new Date(iso).getTime();
    var mins = Math.round(diffMs / 60000);
    if (mins < 1) return "just now";
    if (mins < 60) return mins + "m ago";
    var hours = Math.round(mins / 60);
    if (hours < 24) return hours + "h ago";
    var days = Math.round(hours / 24);
    return days + "d ago";
  }

  /* ---------------- Severity / status badge HTML helpers ---------------- */
  function sevBadge(sev, extra) {
    return '<span class="badge badge--' + sev + ' ' + (extra || '') + '"><span class="badge__dot"></span>' + window.IIQ.sevLabel[sev] + '</span>';
  }
  function statusBadge(status, live) {
    var cls = "badge badge--" + status + (live ? " badge--live" : "");
    return '<span class="' + cls + '"><span class="badge__dot"></span>' + window.IIQ.statusLabel[status] + '</span>';
  }
  function roleBadge(role) {
    return '<span class="badge badge--role">' + window.IIQ.roleLabel[role] + '</span>';
  }
  function avatar(member, size) {
    var sizeClass = size ? (" avatar--" + size) : "";
    var statusDot = member.status ? '<span class="avatar__status' + (member.status !== "online" ? " avatar__status--" + member.status : "") + '"></span>' : "";
    return '<span class="avatar' + sizeClass + '" title="' + member.name + '">' + member.initials + statusDot + '</span>';
  }

  /* ---------------- Simulated live timeline update ---------------- */
  var LIVE_SNIPPETS = [
    { actorIdx: 1, body: "Checked service logs again — error rate trending down slightly." },
    { actorIdx: 2, body: "Confirmed the fix is live in all regions." },
    { actorIdx: 0, body: "Pinged the customer success team with a heads up." },
    { actorIdx: 1, body: "No new errors in the last 3 minutes." },
    { actorIdx: 2, body: "Double-checked downstream services — no secondary impact detected." }
  ];
  var liveTick = 0;

  function simulateLiveUpdate(incident, onAppend) {
    var snippet = LIVE_SNIPPETS[liveTick % LIVE_SNIPPETS.length];
    liveTick++;
    var responderIds = incident.responders.length ? incident.responders : ["u1"];
    var actorId = responderIds[snippet.actorIdx % responderIds.length];
    var now = new Date();
    var time = now.toTimeString().slice(0, 8);
    var entry = { actor: actorId, type: "note", time: time, body: snippet.body, publish: false, _live: true };
    incident.timeline.push(entry);
    onAppend(entry);
  }

  window.IIQApp = {
    getRole: getRole,
    setRole: setRole,
    getOrgId: getOrgId,
    setOrgId: setOrgId,
    applyRoleVisibility: applyRoleVisibility,
    showToast: showToast,
    openModal: openModal,
    closeModal: closeModal,
    wireOrgSwitcher: wireOrgSwitcher,
    wireRoleSwitcher: wireRoleSwitcher,
    relTime: relTime,
    sevBadge: sevBadge,
    statusBadge: statusBadge,
    roleBadge: roleBadge,
    avatar: avatar,
    simulateLiveUpdate: simulateLiveUpdate,
    init: function () {
      wireOrgSwitcher();
      wireRoleSwitcher();
      applyRoleVisibility();
    }
  };

  document.addEventListener("DOMContentLoaded", function () {
    window.IIQApp.init();
  });
})();
