// Acid Pontoon: glisten-then-nudge for blocked buttons (Gavin, 26 Dec 2026, JS47)
(function () {
  var G = window.aoaGlistenNudge;
  if (!G) return;
  function label(b) { return (b.textContent || "").replace(/\s+/g, " ").trim(); }
  function listNames(btns) {
    var names = btns.map(function (b) { return label(b).replace(/^[^A-Za-z]+/, "").split(" ")[0].toUpperCase(); });
    if (names.length <= 1) return names.join("");
    return names.slice(0, -1).join(", ") + " or " + names[names.length - 1];
  }
  G.watch({
    scope: function () { return document.getElementById("root"); },
    describe: function (b) {
      // only in-game controls: ignore lobby / join-form buttons (e.g. Sit Down before the code is typed)
      if (!(b.closest(".actbar") || b.closest(".hand-actions, .dock, footer, .status-row, .hand-wait, .wait-row"))) return null;
      var bar = b.closest(".actbar");
      var scope = bar || document;
      var valid = Array.prototype.slice.call(scope.querySelectorAll("button.act, button.big-btn")).filter(function (x) {
        return x !== b && !x.disabled && x.getAttribute("aria-disabled") !== "true" && x.offsetParent !== null;
      });
      if (b.closest(".stakebar") || (bar && bar.classList.contains("stakebar"))) {
        var go = scope.querySelector('[data-testid="btn-stake"]');
        return { key: "stake|" + (b.dataset.testid || label(b)), targets: go ? [go] : valid, message: "Tap START to lock in your stake!" };
      }
      if (b.matches('[data-testid="btn-stick"]') || /STICK/i.test(label(b))) {
        var others = valid.filter(function (x) { return !/STICK/i.test(label(x)); });
        var need = (label(b).match(/(\d+)\+/) || [])[1];
        return {
          key: "stick|" + label(b) + "|" + listNames(others),
          targets: others,
          message: (need ? "Need " + need + "+ to Stick — " : "Can't Stick yet — ") + (others.length ? "tap " + listNames(others) + "!" : "wait for your next card!"),
        };
      }
      if (!valid.length) {
        var any = Array.prototype.slice.call(document.querySelectorAll("button.big-btn, button.act")).filter(function (x) { return !x.disabled && x.offsetParent !== null; });
        if (!any.length) return null;
        valid = any;
      }
      return { key: "btn|" + (b.dataset.testid || label(b)) + "|" + listNames(valid), targets: valid, message: "Tap " + listNames(valid) + "!" };
    },
  });
})();
