
const { Client, GatewayIntentBits } = require("discord.js");
const { createClient } = require("@supabase/supabase-js");
const http = require("http");

// اتصال Supabase من الخادم
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildMembers
  ]
});

let botReady = false;
let messagesCount = 0;

client.once("ready", () => {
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

// نظام الترحيب التلقائي
client.on("guildMemberAdd", async (member) => {
  try {
    const { data, error } = await supabase
      .from("teoki_welcome")
      .select("channel_id, welcome_message, enabled")
      .eq("guild_id", member.guild.id)
      .maybeSingle();

    if (error) throw error;

    if (!data || !data.enabled) return;

    const channel = await member.guild.channels.fetch(data.channel_id);

    if (!channel || !channel.isTextBased()) return;

    const welcomeText = data.welcome_message
      .replaceAll("{user}", `<@${member.id}>`)
      .replaceAll("{server}", member.guild.name);

    await channel.send({ content: welcomeText });

    console.log(`Welcome sent in ${member.guild.name}`);
  } catch (error) {
    console.error("Welcome error:", error.message);
  }
});

// API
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
