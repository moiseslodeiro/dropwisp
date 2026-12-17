# Dropwisp landing

Sitio de presentación bilingüe de Dropwisp, pensado para publicarse en GitHub Pages.
No necesita backend, build ni dependencias en tiempo de ejecución.

- Español: `/`
- English: `/en/`
- Página 404 bilingüe
- Fuentes self-hosted, sin analítica ni peticiones a terceros
- Tipografía: [Space Grotesk](https://github.com/floriankarsten/space-grotesk), licencia OFL incluida en `assets/fonts/OFL.txt`

## Preview local

```bash
python3 -m http.server 4173 -d landing
```

Abre <http://localhost:4173>. La versión inglesa está en `/en/`.

En local, los CTAs apuntan a `https://app.dropwisp.example`. Es un dominio reservado
para ejemplos: evita que un clic accidental llegue a un servicio real. Los tokens
`__SITE_URL__` y `__REPO_URL__` se sustituyen durante el deploy.

## Publicar en GitHub Pages

El workflow [`.github/workflows/pages.yml`](../.github/workflows/pages.yml) publica la
carpeta `landing/` cuando hay cambios en `main`, o manualmente con **Actions → Deploy
landing to GitHub Pages → Run workflow**.

Pasos la primera vez:

1. Crea el repositorio en GitHub y sube el proyecto.
2. Entra en **Settings → Pages**.
3. En **Build and deployment → Source**, elige **GitHub Actions**.
4. Opcional pero recomendado: en **Settings → Secrets and variables → Actions → Variables**,
   crea `DROPWISP_APP_URL` con la URL pública de la app
   (por ejemplo `https://app.tudominio.com`).
5. Ejecuta el workflow o haz push a `main`.

La URL del sitio aparecerá en el job `deploy`. Para un repositorio de proyecto suele ser
`https://USUARIO.github.io/REPO/`.

> GitHub Pages solo sirve contenido estático. El formulario real de subida y descarga vive
> en la aplicación; esta landing únicamente enlaza a ella. En repositorios privados,
> GitHub Pages requiere un plan que lo permita.

### Variables y tokens

| Valor | Origen | Uso |
| --- | --- | --- |
| `__SITE_URL__` | `actions/configure-pages` (`base_url`) | Canonical, hreflang, OG, sitemap y robots |
| `__REPO_URL__` | `github.server_url` + `github.repository` | Enlaces a GitHub y documentación |
| `https://app.dropwisp.example` | Variable `DROPWISP_APP_URL` | CTAs de la app |

El workflow copia `landing/` a `_site/`, sustituye los tokens y publica el artefacto.
Si `DROPWISP_APP_URL` no está definida, verás un aviso en el job y los CTAs quedarán
apuntando al dominio de ejemplo.

### Dominio personalizado

1. Añade un archivo `landing/CNAME` con el dominio, por ejemplo `dropwisp.com`.
2. Configura el DNS según la documentación de GitHub Pages.
3. En **Settings → Pages**, activa **Enforce HTTPS**.

`actions/configure-pages` detecta el dominio y genera las URLs absolutas correctas.

## Estructura

```
landing/
├── index.html                 # Español
├── en/index.html              # English
├── 404.html                   # 404 autocontenida y bilingüe
├── assets/
│   ├── styles.css             # Sistema de diseño compartido
│   ├── main.js                # Mejoras progresivas (contenido visible sin JS)
│   ├── logo.svg
│   ├── favicon.svg
│   ├── og-image.png           # Open Graph ES
│   ├── og-image-en.png        # Open Graph EN
│   └── fonts/                 # Space Grotesk (WOFF2) + licencia OFL
├── scripts/generate-og.py     # Utilidad de desarrollo para regenerar las OG
├── robots.txt
├── sitemap.xml
├── site.webmanifest
└── .nojekyll
```

## Editar contenido

Las dos versiones comparten estructura y clases; los textos están escritos directamente
en cada HTML. Si cambias una sección, actualiza también la otra y mantén los mismos `id`
(`#how`, `#features`, `#security`, `#faq`) para que el selector de idioma conserve el ancla.

Checklist rápido:

- [ ] Los enlaces internos usan los mismos `id` en ES/EN.
- [ ] Las rutas de assets en inglés empiezan por `../assets/`.
- [ ] Los enlaces a la app usan `https://app.dropwisp.example` (el workflow los sustituye).
- [ ] No se añaden scripts, fuentes ni píxeles de terceros.
- [ ] `canonical`, `hreflang` y `og:url` apuntan a `__SITE_URL__` / `__SITE_URL__en/`.

### Regenerar las imágenes Open Graph

Requiere Pillow y la fuente Space Grotesk instalada:

```bash
python3 landing/scripts/generate-og.py
```

Genera `assets/og-image.png` y `assets/og-image-en.png` a 1200×630.

## Comprobaciones

```bash
# Servir y revisar ambas versiones
python3 -m http.server 4173 -d landing

# Comprobar que no hay recursos externos inesperados en el HTML
rg -n "https?://" landing --glob '*.html' \
  | rg -v "__SITE_URL__|__REPO_URL__|app\.dropwisp\.example|schema\.org|w3\.org"

# Revisar enlaces y assets locales
python3 - <<'PY'
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlparse

root = Path("landing")
errors = []

class Links(HTMLParser):
    def __init__(self, page):
        super().__init__()
        self.page = page
    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        for key in ("href", "src"):
            value = attrs.get(key)
            if not value or value.startswith(("#", "http:", "https:", "mailto:", "data:", "__")):
                continue
            target = (self.page.parent / value.split("#")[0].split("?")[0]).resolve()
            if not target.exists():
                errors.append(f"{self.page}: {key}={value}")

for page in root.rglob("*.html"):
    Links(page).feed(page.read_text(encoding="utf-8"))

print("\n".join(errors) if errors else "OK: no hay enlaces locales rotos")
PY
```

Antes de publicar, revisa también:

- Menú móvil a 320/390 px y layout a 768/1024/1280 px.
- Cambio ES/EN y conservación del ancla.
- Navegación con teclado y foco visible.
- `prefers-reduced-motion` activado.
- Que las URLs del sitemap y los canonical no contengan `__SITE_URL__` tras el deploy.
