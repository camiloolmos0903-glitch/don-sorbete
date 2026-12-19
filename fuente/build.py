"""Une src/app.html + estilos.css + app.js e incrusta los logos -> index.html"""
import base64, pathlib
d = pathlib.Path(__file__).parent
html = (d / "src/app.html").read_text(encoding="utf-8")
html = html.replace("{{CSS}}", (d / "src/estilos.css").read_text(encoding="utf-8"))
html = html.replace("{{JS}}", (d / "src/app.js").read_text(encoding="utf-8"))
uri = lambda f: "data:image/png;base64," + base64.b64encode((d / f).read_bytes()).decode()
html = html.replace("{{LOGO}}", uri("logo.png")).replace("{{ICONO}}", uri("icono.png"))
(d / "index.html").write_text(html, encoding="utf-8")
print("ok", len(html) // 1024, "KB")
