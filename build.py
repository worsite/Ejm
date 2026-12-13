"""Genera dist/app.js (todos los módulos de src/) y dist/Fundacion-MT.html (un solo archivo con logo, estilos y config)."""
import base64, glob, os
r = os.path.dirname(os.path.abspath(__file__)) + "/"
rd = lambda f: open(r + f, encoding="utf8").read()
b64 = lambda f, m: "data:%s;base64,%s" % (m, base64.b64encode(open(r + f, "rb").read()).decode())
os.makedirs(r + "dist", exist_ok=True)
modulos = "\n\n".join(open(f, encoding="utf8").read() for f in sorted(glob.glob(r + "src/*.js")))
app = '/* Fundación MT · Red de Apoyo — Inventario y Tesorería (archivo generado por build.py: no editar, editar src/) */\n(() => {\n"use strict";\n' + modulos + "\n})();\n"
open(r + "dist/app.js", "w", encoding="utf8").write(app)
h = rd("index.html")
cfg = rd("config.js") + '\nwindow.MT_LOGO = "%s";' % b64("assets/logo.webp", "image/webp")
h = h.replace('href="assets/favicon.png"', 'href="%s"' % b64("assets/favicon.png", "image/png"))
h = h.replace('<link rel="stylesheet" href="styles.css">', "<style>\n%s\n</style>" % rd("styles.css"))
h = h.replace('<script src="config.js"></script>', "<script>\n%s\n</script>" % cfg).replace('<script src="dist/app.js"></script>', "<script>\n%s\n</script>" % app)
open(r + "dist/Fundacion-MT.html", "w", encoding="utf8").write(h)
print("OK", len(app) // 1024, "KB app.js;", os.path.getsize(r + "dist/Fundacion-MT.html") // 1024, "KB html")
