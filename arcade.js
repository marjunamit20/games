/* ==========================================================================
   NEON ARCADE — hub controller.
   Owns view switching, the game registry and the shared "back to menu" /
   "play game" wiring. Each game registers an { enter, stop } API so only the
   active game can ever keep an animation loop alive.
   ========================================================================== */

(function () {
    "use strict";

    const ARCADE = (window.ARCADE = {
        activeView: "menu",
        games: {},

        registerGame(name, api) {
            this.games[name] = api;
            return api;
        },

        showView
    });

    function showView(name) {
        const nextView = document.getElementById(name + "View");
        if (!nextView || name === ARCADE.activeView) return;

        const previous = ARCADE.activeView;

        const previousGame = ARCADE.games[previous];
        if (previousGame && typeof previousGame.stop === "function") {
            previousGame.stop();
        }

        document.querySelectorAll(".arcade-view").forEach((view) => {
            view.classList.toggle("is-active", view === nextView);
        });

        ARCADE.activeView = name;

        const nextGame = ARCADE.games[name];
        if (nextGame && typeof nextGame.enter === "function") {
            nextGame.enter();
        }

        window.dispatchEvent(
            new CustomEvent("arcade:view-change", {
                detail: { view: name, previous }
            })
        );

        window.scrollTo({ top: 0, behavior: "smooth" });
    }

    document.addEventListener("click", (event) => {
        const playTarget = event.target.closest("[data-game]");
        if (playTarget) {
            showView(playTarget.dataset.game);
            return;
        }

        const menuTarget = event.target.closest("[data-menu]");
        if (menuTarget) {
            showView("menu");
        }
    });

    document.addEventListener("keydown", (event) => {
        if (event.code === "Escape" && ARCADE.activeView !== "menu") {
            showView("menu");
        }
    });
})();
