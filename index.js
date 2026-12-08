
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

const server = http.createServer((req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Content-Type", "application/json");

  if (req.url === "/api/status") {
    res.end(JSON.stringify({
      name: "TEOKI BOT",
      online: botReady,
      servers: client.guilds.cache.size
    }));
    return;
  }

  res.end(JSON.stringify({ message: "TEOKI API is running" }));
});

server.listen(process.env.PORT || 3000, "0.0.0.0");

client.login(process.env.DISCORD_TOKEN);
