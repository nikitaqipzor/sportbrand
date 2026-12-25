import { createRoot } from "react-dom/client";
import { Component } from "react";
import "./app/globals.css";
import Page from "./app/page";
class Recovery extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <main className="loading">
        <h1>Не удалось открыть раздел</h1>
        <button onClick={() => location.reload()}>Вернуться в дневник</button>
      </main>
    ) : (
      this.props.children
    );
  }
}
createRoot(document.getElementById("root")).render(
  <Recovery>
    <Page />
  </Recovery>,
);
if (import.meta.env.PROD && navigator.serviceWorker)
  navigator.serviceWorker
    .register("/sw.js")
    .catch(() => console.warn("Кэш недоступен"));
