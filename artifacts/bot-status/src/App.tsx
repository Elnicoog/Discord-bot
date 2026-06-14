export default function App() {
  const commands = [
    { cat: "💰 Economía", items: ["/saldo", "/trabajar", "/pescar", "/minar", "/mendigar", "/asaltar", "/ranking"] },
    { cat: "🛒 Tienda", items: ["/tienda", "/comprar", "/inventario", "/usar", "/regalar"] },
    { cat: "🎰 Apuestas", items: ["/tragaperras", "/blackjack", "/duelo"] },
    { cat: "👻 Phasmophobia", items: ["/phasmo (automático cada 5h)"] },
    { cat: "🪨 Juegos", items: ["/ppt", "/suplicar"] },
    { cat: "ℹ️ Info", items: ["/perfil", "/servidor", "/ayuda", "/ping"] },
  ];

  return (
    <div style={{ minHeight: "100vh", background: "#0f1117", color: "#e2e8f0", fontFamily: "'Segoe UI', sans-serif" }}>
      {/* Header */}
      <div style={{ background: "linear-gradient(135deg, #5865f2 0%, #7c3aed 100%)", padding: "60px 20px", textAlign: "center" }}>
        <div style={{ fontSize: 72, marginBottom: 16 }}>🐱</div>
        <h1 style={{ fontSize: 42, fontWeight: 800, margin: 0, color: "#fff" }}>FelinoArmy Bot</h1>
        <p style={{ fontSize: 18, color: "rgba(255,255,255,0.85)", marginTop: 10 }}>
          El bot oficial del servidor FelinoArmy
        </p>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8, marginTop: 16, background: "rgba(0,0,0,0.25)", padding: "6px 18px", borderRadius: 999 }}>
          <span style={{ width: 10, height: 10, borderRadius: "50%", background: "#57f287", display: "inline-block" }} />
          <span style={{ color: "#fff", fontSize: 14 }}>En línea</span>
        </div>
      </div>

      {/* Commands */}
      <div style={{ maxWidth: 900, margin: "0 auto", padding: "48px 20px" }}>
        <h2 style={{ textAlign: "center", fontSize: 28, fontWeight: 700, marginBottom: 32, color: "#c4b5fd" }}>
          Comandos disponibles
        </h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 20 }}>
          {commands.map((c) => (
            <div key={c.cat} style={{ background: "#1e2130", border: "1px solid #2d3148", borderRadius: 12, padding: 20 }}>
              <h3 style={{ margin: "0 0 12px", fontSize: 16, fontWeight: 700, color: "#a5b4fc" }}>{c.cat}</h3>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {c.items.map((cmd) => (
                  <code key={cmd} style={{ background: "#0f1117", padding: "4px 10px", borderRadius: 6, fontSize: 13, color: "#e2e8f0" }}>
                    {cmd}
                  </code>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Features */}
        <div style={{ marginTop: 48, display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 16 }}>
          {[
            { icon: "🪙", title: "Sistema de economía", desc: "Gana monedas trabajando, pescando y minando" },
            { icon: "🛒", title: "Tienda de objetos", desc: "Compra items que potencian tus ganancias" },
            { icon: "👻", title: "Phasmophobia", desc: "Minijuego automático cada 5 horas" },
            { icon: "🎰", title: "Apuestas", desc: "Tragaperras, blackjack y duelos 1v1" },
            { icon: "🍞", title: "Sistema de migajas", desc: "Suplica y acumula migajas únicas" },
            { icon: "📺", title: "Alertas TikTok", desc: "Notificaciones de @sonfelinoguias" },
          ].map((f) => (
            <div key={f.title} style={{ background: "#1e2130", border: "1px solid #2d3148", borderRadius: 12, padding: 20, textAlign: "center" }}>
              <div style={{ fontSize: 36, marginBottom: 10 }}>{f.icon}</div>
              <h4 style={{ margin: "0 0 6px", fontSize: 15, fontWeight: 700, color: "#c4b5fd" }}>{f.title}</h4>
              <p style={{ margin: 0, fontSize: 13, color: "#94a3b8" }}>{f.desc}</p>
            </div>
          ))}
        </div>
      </div>

      <div style={{ textAlign: "center", padding: "24px", color: "#4a5568", fontSize: 13 }}>
        FelinoArmy Bot © 2025 — Hecho con 💜
      </div>
    </div>
  );
}
