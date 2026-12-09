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

function applySchemeMeta(scheme: ExplicitScheme | null): void {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (meta) {
    meta.content = scheme ?? "light dark";
  }
}

export function initThemeToggle(button: HTMLButtonElement): void {
  let memoryOverride: ExplicitScheme | null = readStoredScheme();
  applySchemeMeta(memoryOverride);

  button.addEventListener("click", () => {
    const system = getSystemScheme();
    const currentRendered: ExplicitScheme = memoryOverride ?? system;
    const target: ExplicitScheme = currentRendered === "dark" ? "light" : "dark";

    if (target === system) {
      memoryOverride = null;
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        /* Storage blocked; keep in-memory reset. */
      }
    } else {
      memoryOverride = target;
      try {
        localStorage.setItem(STORAGE_KEY, target);
      } catch {
        /* Storage blocked; keep in-memory override. */
      }
    }
    applySchemeMeta(memoryOverride);
  });

  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY) return;
    memoryOverride =
      event.newValue === "light" || event.newValue === "dark" ? event.newValue : null;
    applySchemeMeta(memoryOverride);
  });
}
