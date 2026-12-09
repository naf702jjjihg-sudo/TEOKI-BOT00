
const { Client, GatewayIntentBits } = require("discord.js");
const http = require("http");

const client = new Client({
  intents: [GatewayIntentBits.Guilds]
});

let botReady = false;

client.once("ready", () => {
  botReady = true;
  console.log(`TEOKI BOT online: ${client.user.tag}`);
});

client.on("error", (error) => {
  console.error("Discord error:", error.message);
});

const server = http.createServer((req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Content-Type", "application/json");

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    return res.end();
  }

  const pathname = new URL(req.url, "http://localhost").pathname.replace(/\/+$/, "");

if (pathname === "/api/status") {

  res.end(JSON.stringify({
    message: "TEOKI API is running"
  }));
});

const PORT = Number(process.env.PORT) || 3000;

server.listen(PORT, "0.0.0.0", () => {
  console.log(`TEOKI API running on port ${PORT}`);
});

client.login(process.env.DISCORD_TOKEN).catch((error) => {
  console.error("Discord login failed:", error.message);
});
