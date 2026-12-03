// Site navbar: hamburger toggle on small screens, click-to-open dropdowns,
// and highlight of the section currently on screen.
(function () {
  const nav = document.querySelector(".site-nav");
  if (!nav) return;
  nav.classList.add("nav-js");

  const burger = nav.querySelector(".nav-burger");
  const groups = nav.querySelectorAll(".nav-group");

  function closeGroups(except) {
    groups.forEach((g) => {
      if (g !== except) {
        g.classList.remove("open");
        g.querySelector(".nav-toggle").setAttribute("aria-expanded", "false");
      }
    });
  }

  burger.addEventListener("click", () => {
    const open = nav.classList.toggle("menu-open");
    burger.setAttribute("aria-expanded", String(open));
  });

  groups.forEach((g) => {
    const toggle = g.querySelector(".nav-toggle");
    toggle.addEventListener("click", (e) => {
      e.stopPropagation();
      const open = !g.classList.contains("open");
      closeGroups(g);
      g.classList.toggle("open", open);
      toggle.setAttribute("aria-expanded", String(open));
    });
  });

  // Close menus after a link is chosen, on outside click, or on Escape
  nav.querySelectorAll(".nav-collapse a").forEach((a) =>
    a.addEventListener("click", () => {
      closeGroups();
      nav.classList.remove("menu-open");
      burger.setAttribute("aria-expanded", "false");
    })
  );
  document.addEventListener("click", (e) => {
    if (!nav.contains(e.target)) closeGroups();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeGroups();
  });

  // Highlight the menu item for the section in view (home page only)
  const links = [...nav.querySelectorAll('a[href^="#"]')];
  const sections = links
    .map((a) => document.querySelector(a.getAttribute("href")))
    .filter(Boolean);
  if (!sections.length || !("IntersectionObserver" in window)) return;

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const id = "#" + entry.target.id;
        links.forEach((a) => a.classList.toggle("active", a.getAttribute("href") === id));
        groups.forEach((g) =>
          g.classList.toggle("has-active", !!g.querySelector(`a[href="${id}"]`))
        );
      });
    },
    { rootMargin: "-40% 0px -55% 0px" }
  );
  sections.forEach((s) => observer.observe(s));
})();
