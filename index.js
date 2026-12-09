
const { Client, GatewayIntentBits } = require("discord.js");
const http = require("http");

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages
GatewayIntentBits.GuildMembers
  ]
});

let botReady = false;
let messagesCount = 0;

client.once("clientReady", () => {
  botReady = true;
  console.log(`TEOKI BOT online: ${client.user.tag}`);
});

client.on("error", (error) => {
  console.error("Discord error:", error.message);
});

// حساب الرسائل الجديدة
client.on("messageCreate", (message) => {
  if (!message.author.bot) {
    messagesCount++;
  }
});

const server = http.createServer((req, res) => {
  const pathname = new URL(req.url, "http://localhost").pathname;

  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Content-Type", "application/json");

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    return res.end();
  }

  if (pathname === "/api/status") {
    const guilds = botReady
      ? Array.from(client.guilds.cache.values())
      : [];

    const membersCount = guilds.reduce(
      (total, guild) => total + guild.memberCount,
      0
    );

    res.writeHead(200);

    return res.end(JSON.stringify({
      name: "TEOKI BOT",
      online: botReady,
      servers: guilds.length,
      members: membersCount,
      messages: messagesCount
    }));
  }

  res.writeHead(200);
  res.end(JSON.stringify({
    message: "TEOKI API is running"
  }));
});

const PORT = process.env.PORT || 8080;

server.listen(PORT, "0.0.0.0", () => {
  console.log(`TEOKI API running on port ${PORT}`);
});

client.login(process.env.DISCORD_TOKEN).catch((error) => {
  console.error("Discord login failed:", error.message);
});
