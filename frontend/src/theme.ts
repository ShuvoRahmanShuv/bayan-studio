const STORAGE_KEY = "color-scheme";

type ExplicitScheme = "light" | "dark";

function getSystemScheme(): ExplicitScheme {
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function readStoredScheme(): ExplicitScheme | null {
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    return val === "light" || val === "dark" ? val : null;
  } catch {
    return null;
  }
}

function applyScheme(scheme: ExplicitScheme | null): void {
  const effective: ExplicitScheme = scheme ?? getSystemScheme();
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (meta) {
    meta.content = scheme ?? "light dark";
  }
  const themeColor = effective === "dark" ? "#080A0F" : "#FAF9F6";
  const themeMetas = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]');
  if (themeMetas.length > 0) {
    themeMetas.forEach((m) => {
      if (!m.media || (scheme !== null)) {
        m.content = themeColor;
      }
    });
  }
  if (scheme) {
    document.documentElement.dataset.theme = scheme;
  } else {
    delete document.documentElement.dataset.theme;
  }
  document.documentElement.dataset.resolvedTheme = effective;
}

export function initThemeToggle(button: HTMLButtonElement | null): void {
  let memoryOverride: ExplicitScheme | null = readStoredScheme();
  applyScheme(memoryOverride);

  const syncButtonAria = () => {
    if (!button) return;
    const active = memoryOverride ?? getSystemScheme();
    button.setAttribute("aria-label", active === "dark" ? "Switch to light mode" : "Switch to dark mode");
    button.setAttribute("aria-pressed", String(active === "dark"));
  };
  syncButtonAria();

  button?.addEventListener("click", () => {
    const system = getSystemScheme();
    const currentRendered: ExplicitScheme = memoryOverride ?? system;
    const target: ExplicitScheme = currentRendered === "dark" ? "light" : "dark";

    if (target === system) {
      memoryOverride = null;
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        /* ignore */
      }
    } else {
      memoryOverride = target;
      try {
        localStorage.setItem(STORAGE_KEY, target);
      } catch {
        /* ignore */
      }
    }
    applyScheme(memoryOverride);
    syncButtonAria();
  });

  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  mq.addEventListener("change", () => {
    if (!memoryOverride) {
      applyScheme(null);
      syncButtonAria();
    }
  });

  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY) return;
    memoryOverride =
      event.newValue === "light" || event.newValue === "dark" ? event.newValue : null;
    applyScheme(memoryOverride);
    syncButtonAria();
  });
}
