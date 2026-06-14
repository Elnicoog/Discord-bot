import { startBot } from "./bot/index.js";

startBot().catch((err) => {
  console.error("Error fatal al iniciar el bot:", err);
  process.exit(1);
});
