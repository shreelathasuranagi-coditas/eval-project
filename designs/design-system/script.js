/* ==========================================================================
   IncidentIQ Design System — showcase interactions
   Minimal vanilla JS to demo interactive states: theme toggle, tabs,
   modal open/close, loading-button demo, and a toast trigger.
   ========================================================================== */

(function () {
  "use strict";

  /* ---- Theme toggle (persists choice in localStorage) ---- */
  var root = document.documentElement;
  var themeToggleBtn = document.getElementById("theme-toggle");
  var themeToggleLabel = document.getElementById("theme-toggle-label");
  var STORAGE_KEY = "incidentiq-theme";

  function applyTheme(theme) {
    if (theme === "light" || theme === "dark") {
      root.setAttribute("data-theme", theme);
    } else {
      root.removeAttribute("data-theme");
    }
    if (themeToggleLabel) {
      var current = theme || (window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
      themeToggleLabel.textContent = current === "light" ? "Switch to dark" : "Switch to light";
    }
  }

  var savedTheme = null;
  try { savedTheme = localStorage.getItem(STORAGE_KEY); } catch (e) { /* storage unavailable */ }
  applyTheme(savedTheme);

  if (themeToggleBtn) {
    themeToggleBtn.addEventListener("click", function () {
      var current = root.getAttribute("data-theme") ||
        (window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
      var next = current === "light" ? "dark" : "light";
      applyTheme(next);
      try { localStorage.setItem(STORAGE_KEY, next); } catch (e) { /* storage unavailable */ }
    });
  }

  /* ---- Tabs ---- */
  var tabContainer = document.getElementById("demo-tabs");
  if (tabContainer) {
    var tabButtons = tabContainer.querySelectorAll(".tabs__btn");
    var tabPanels = tabContainer.querySelectorAll(".tabs__panel");
    tabButtons.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var target = btn.getAttribute("data-tab");
        tabButtons.forEach(function (b) { b.classList.toggle("is-active", b === btn); });
        tabPanels.forEach(function (p) {
          p.classList.toggle("is-active", p.getAttribute("data-panel") === target);
        });
      });
    });
  }

  /* ---- Modal ---- */
  var modalOverlay = document.getElementById("modal-overlay");
  var openModalBtn = document.getElementById("open-modal-btn");
  var closeModalBtn = document.getElementById("modal-close-btn");
  var cancelModalBtn = document.getElementById("modal-cancel-btn");
  var confirmModalBtn = document.getElementById("modal-confirm-btn");

  function openModal() {
    if (modalOverlay) {
      modalOverlay.classList.add("is-open");
      document.body.style.overflow = "hidden";
    }
  }
  function closeModal() {
    if (modalOverlay) {
      modalOverlay.classList.remove("is-open");
      document.body.style.overflow = "";
    }
  }

  if (openModalBtn) openModalBtn.addEventListener("click", openModal);
  if (closeModalBtn) closeModalBtn.addEventListener("click", closeModal);
  if (cancelModalBtn) cancelModalBtn.addEventListener("click", closeModal);
  if (confirmModalBtn) {
    confirmModalBtn.addEventListener("click", function () {
      closeModal();
      showToast({
        type: "danger",
        title: "SEV incident declared",
        body: "All responders have been notified and the live timeline has started."
      });
    });
  }
  if (modalOverlay) {
    modalOverlay.addEventListener("click", function (e) {
      if (e.target === modalOverlay) closeModal();
    });
  }
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && modalOverlay && modalOverlay.classList.contains("is-open")) {
      closeModal();
    }
  });

  /* ---- Loading button demo: default -> loading -> back to default ---- */
  var loadingBtn = document.getElementById("loading-demo-btn");
  if (loadingBtn) {
    var defaultHTML = loadingBtn.innerHTML;
    loadingBtn.addEventListener("click", function () {
      if (loadingBtn.classList.contains("is-disabled")) return;
      loadingBtn.innerHTML = '<span class="spinner"></span>Declaring…';
      loadingBtn.classList.add("is-disabled");
      setTimeout(function () {
        loadingBtn.innerHTML = defaultHTML;
        loadingBtn.classList.remove("is-disabled");
        showToast({ type: "success", title: "Incident declared", body: "INC-1043 created and responders notified." });
      }, 1600);
    });
  }

  /* ---- Toast trigger ---- */
  var toastStack = document.getElementById("toast-stack");
  var toastTriggerBtn = document.getElementById("toast-trigger-btn");

  function showToast(opts) {
    if (!toastStack) return;
    var type = opts.type || "info";
    var toast = document.createElement("div");
    toast.className = "toast toast--" + type;
    toast.innerHTML =
      '<div>' +
        '<p class="toast__title">' + opts.title + '</p>' +
        '<p class="toast__body">' + opts.body + '</p>' +
      '</div>' +
      '<button class="toast__close" aria-label="Dismiss">&times;</button>';
    toastStack.appendChild(toast);

    var removeTimer = setTimeout(remove, 4500);
    toast.querySelector(".toast__close").addEventListener("click", remove);

    function remove() {
      clearTimeout(removeTimer);
      toast.style.transition = "opacity 150ms ease, transform 150ms ease";
      toast.style.opacity = "0";
      toast.style.transform = "translateX(16px)";
      setTimeout(function () { toast.remove(); }, 150);
    }
  }

  if (toastTriggerBtn) {
    toastTriggerBtn.addEventListener("click", function () {
      showToast({
        type: "info",
        title: "Status page updated",
        body: "Your latest update is now visible to external stakeholders."
      });
    });
  }

  /* Expose for reuse by other mockup pages that link this script */
  window.IncidentIQDS = { showToast: showToast, openModal: openModal, closeModal: closeModal };
})();
