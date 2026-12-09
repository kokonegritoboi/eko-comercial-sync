export default function HomePage() {
  return (
    <main
      style={{
        width: "100vw",
        height: "100dvh",
        margin: 0,
        padding: 0,
        overflow: "hidden",
        backgroundColor: "#05080b",
      }}
    >
      <iframe
        src="/club-3d/index.html"
        title="D3KO // Módulo EKO — Experiencia Interactiva 3D"
        allow="autoplay; fullscreen"
        style={{
          width: "100%",
          height: "100%",
          border: "none",
          display: "block",
        }}
      />
    </main>
  );
}
